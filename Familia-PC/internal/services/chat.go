package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"Familia/internal/sense"
	"Familia/internal/services/skill"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	MaxRecentHistory          = 6
	MaxRetainedDocHistory     = 2
	MaxRetainedDocHistoryChar = 100000

	docHeaderPrefix = "[Attached Document: "
	docContentStart = "--- Document Content ---"
	docContentEnd   = "--- End Document Content ---"
)

var (
	mdBulletRe     = regexp.MustCompile(`(?m)^([ \t]*)\*[ \t]+`)
	mdBoldItalicRe = regexp.MustCompile(`\*\*\*([^\n]+?)\*\*\*`)
	mdBoldRe       = regexp.MustCompile(`\*\*([^\n]+?)\*\*`)
	mdItalicRe     = regexp.MustCompile(`\*([^\s*][^*\n]*?[^\s*]|[^\s*])\*`)
	multiSpaceRe   = regexp.MustCompile(`[ \t]{2,}`)
	multiNewlineRe = regexp.MustCompile(`\n{3,}`)
)

type ChatService struct {
	cfg             *internal.Config
	followGlobalCfg bool
	stateTracker    *sense.StateTracker
	memoryService   *MemoryService
	httpClient      *http.Client
	historyMu       sync.RWMutex
	recentHistory   []dto.Message
	activeMu        sync.Mutex
	activeReqSeq    uint64
	activeCancel    context.CancelFunc
}

func NewChatService(cfg *internal.Config) *ChatService {
	if cfg == nil {
		return &ChatService{
			cfg:             internal.GetConfig(),
			followGlobalCfg: true,
		}
	}
	return &ChatService{
		cfg:             cfg,
		followGlobalCfg: cfg == internal.AppConfig,
	}
}

func (s *ChatService) SetStateTracker(tracker *sense.StateTracker) {
	s.stateTracker = tracker
}

func (s *ChatService) SetMemoryService(memoryService *MemoryService) {
	s.memoryService = memoryService
}

func (s *ChatService) getConfig() *internal.Config {
	if s.followGlobalCfg {
		if cfg := internal.GetConfig(); cfg != nil {
			return cfg
		}
	}
	return s.cfg
}

// parseDocumentBlock parses a formatted document block created by FetchLLM.
// It returns the document name, the end offset of the document block (right after docContentEnd), and whether a valid block was found.
func parseDocumentBlock(content string) (docName string, bodyLen int, blockEnd int, ok bool) {
	if !strings.HasPrefix(content, docHeaderPrefix) {
		return "", 0, 0, false
	}
	headerEnd := strings.Index(content, "]\n"+docContentStart+"\n")
	if headerEnd < len(docHeaderPrefix) {
		return "", 0, 0, false
	}
	docName = content[len(docHeaderPrefix):headerEnd]
	bodyStart := headerEnd + len("]\n"+docContentStart+"\n")
	endMarkerRel := strings.Index(content[bodyStart:], "\n"+docContentEnd)
	if endMarkerRel < 0 {
		return "", 0, 0, false
	}
	blockEnd = bodyStart + endMarkerRel + len("\n"+docContentEnd)
	return docName, endMarkerRel, blockEnd, true
}

func replaceDocumentBlock(content, replacementBlock string) string {
	_, _, blockEnd, ok := parseDocumentBlock(content)
	if !ok {
		return content
	}
	rest := strings.TrimLeft(content[blockEnd:], "\r\n")
	if rest == "" {
		return replacementBlock
	}
	return replacementBlock + "\n\n" + rest
}

func applyDocumentHistoryBudget(history []dto.Message, maxDocs, maxChars int) ([]dto.Message, int, int) {
	out := make([]dto.Message, len(history))
	copy(out, history)

	retainedDocs := 0
	retainedChars := 0
	for i := len(out) - 1; i >= 0; i-- {
		if out[i].Role != "user" {
			continue
		}
		text, ok := out[i].Content.(string)
		if !ok {
			continue
		}
		docName, bodyLen, _, hasDoc := parseDocumentBlock(text)
		if !hasDoc {
			continue
		}

		if retainedDocs < maxDocs && retainedChars+bodyLen <= maxChars {
			retainedDocs++
			retainedChars += bodyLen
			continue
		}

		out[i].Content = replaceDocumentBlock(
			text,
			fmt.Sprintf("[Attached Document: %s]\n[Previously attached document '%s' omitted to stay within context budget]", docName, docName),
		)
	}
	return out, retainedDocs, retainedChars
}

func (s *ChatService) updateRecentHistory(chatHistory []dto.Message, userPrompt, assistantReply string) {
	combined := make([]dto.Message, 0, len(chatHistory)+2)
	for _, m := range chatHistory {
		if m.Role == "user" || m.Role == "assistant" {
			if m.Role == "user" {
				if text, ok := m.Content.(string); ok {
					if docName, _, _, hasDoc := parseDocumentBlock(text); hasDoc {
						m.Content = replaceDocumentBlock(text, fmt.Sprintf("[Attached Document: %s] (content omitted in proactive summary)", docName))
					}
				}
			}
			combined = append(combined, m)
		}
	}
	if strings.TrimSpace(userPrompt) != "" {
		combined = append(combined, dto.Message{Role: "user", Content: userPrompt})
	}
	if strings.TrimSpace(assistantReply) != "" {
		combined = append(combined, dto.Message{Role: "assistant", Content: assistantReply})
	}
	if len(combined) > MaxRecentHistory {
		combined = combined[len(combined)-MaxRecentHistory:]
	}

	s.historyMu.Lock()
	s.recentHistory = combined
	s.historyMu.Unlock()
}

func (s *ChatService) getHTTPClient() *http.Client {
	if s.httpClient != nil {
		return s.httpClient
	}
	return &http.Client{Timeout: 3 * time.Minute}
}

func (s *ChatService) beginActiveRequest() (context.Context, uint64) {
	ctx, cancel := context.WithCancel(context.Background())

	s.activeMu.Lock()
	prevCancel := s.activeCancel
	s.activeReqSeq++
	seq := s.activeReqSeq
	s.activeCancel = cancel
	s.activeMu.Unlock()

	if prevCancel != nil {
		prevCancel()
	}
	return ctx, seq
}

func (s *ChatService) finishActiveRequest(seq uint64) {
	s.activeMu.Lock()
	cancel := s.activeCancel
	if s.activeReqSeq == seq {
		s.activeCancel = nil
	} else {
		cancel = nil
	}
	s.activeMu.Unlock()

	if cancel != nil {
		cancel()
	}
}

// IsChatBusy reports whether a user FetchLLM request is currently in flight.
func (s *ChatService) IsChatBusy() bool {
	s.activeMu.Lock()
	defer s.activeMu.Unlock()
	return s.activeCancel != nil
}

// CancelCurrentRequest cancels any in-flight FetchLLM HTTP call or tool loop immediately.
func (s *ChatService) CancelCurrentRequest() {
	s.activeMu.Lock()
	cancel := s.activeCancel
	s.activeCancel = nil
	s.activeReqSeq++
	s.activeMu.Unlock()

	if cancel != nil {
		cancel()
	}
}

func (s *ChatService) doRequestWithContext(parentCtx context.Context, payload dto.LLMRequest) (*dto.LLMResponse, error) {
	if parentCtx == nil {
		parentCtx = context.Background()
	}
	jsonBody, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	ctx, cancel := context.WithTimeout(parentCtx, 3*time.Minute)
	defer cancel()

	cfg := s.getConfig()
	endpointURL, _, apiKey := cfg.GetActiveLlmEndpoint()

	req, err := http.NewRequestWithContext(ctx, "POST", endpointURL, bytes.NewBuffer(jsonBody))
	if err != nil {
		return nil, err
	}

	req.Header.Set("Content-Type", "application/json")
	if strings.TrimSpace(apiKey) != "" {
		req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(apiKey))
	}

	client := s.getHTTPClient()
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("connection failed to %s: %w", endpointURL, err)
	}
	defer func() {
		err := resp.Body.Close()
		if err != nil {
			fmt.Println("Error closing response body:", err)
		}
	}()

	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("LLM API error (status %d) from %s: %s", resp.StatusCode, endpointURL, string(bodyBytes))
	}

	var llmResponse dto.LLMResponse
	if err := json.Unmarshal(bodyBytes, &llmResponse); err != nil {
		return nil, fmt.Errorf("failed to parse LLM response from %s: %w (body: %s)", endpointURL, err, string(bodyBytes))
	}

	if len(llmResponse.Choices) == 0 {
		return nil, fmt.Errorf("no choices returned from LLM (%s)", endpointURL)
	}

	return &llmResponse, nil
}

func loadBaseTools() []dto.Tool {
	var tools []dto.Tool
	if err := json.Unmarshal(helpers.GetDefaultToolsBytes(), &tools); err != nil {
		log.Printf("[Tools] Failed to unmarshal embedded core tools: %v", err)
	}
	return tools
}

func normalizeCatalogTargetName(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	trimmed = strings.ReplaceAll(trimmed, "\\", "/")
	if idx := strings.LastIndex(trimmed, "/"); idx >= 0 {
		trimmed = trimmed[idx+1:]
	}
	return strings.TrimSuffix(strings.TrimSpace(trimmed), ".go")
}

func extractCatalogToolName(toolCall dto.ToolCall) string {
	if toolCall.Function.Name != "call_tool" {
		return toolCall.Function.Name
	}
	var top map[string]json.RawMessage
	if strings.TrimSpace(toolCall.Function.Arguments) != "" {
		_ = json.Unmarshal([]byte(toolCall.Function.Arguments), &top)
	}
	for _, key := range []string{"name", "tool", "tool_name", "function_name"} {
		if raw, ok := top[key]; ok {
			var s string
			if json.Unmarshal(raw, &s) == nil && strings.TrimSpace(s) != "" {
				return normalizeCatalogTargetName(s)
			}
		}
	}
	if rawArgs, ok := top["arguments"]; ok {
		var nested map[string]json.RawMessage
		if json.Unmarshal(rawArgs, &nested) == nil {
			for _, key := range []string{"name", "tool", "tool_name", "function_name"} {
				if raw, ok := nested[key]; ok {
					var s string
					if json.Unmarshal(raw, &s) == nil && strings.TrimSpace(s) != "" {
						return normalizeCatalogTargetName(s)
					}
				}
			}
		}
	}
	return ""
}

func splitVisionPayload(result string) (sopText string, imagePayload string) {
	const pngMagic = "iVBORw0KGgo"
	idx := strings.Index(result, pngMagic)
	if idx < 0 {
		return "", result
	}
	rest := result[idx:]
	end := strings.IndexAny(rest, " \t\r\n")
	if end < 0 {
		return strings.TrimSpace(result[:idx]), rest
	}
	img := rest[:end]
	before := strings.TrimSpace(result[:idx])
	after := strings.TrimSpace(rest[end:])
	switch {
	case before != "" && after != "":
		sopText = before + "\n\n" + after
	case before != "":
		sopText = before
	default:
		sopText = after
	}
	return sopText, img
}

func appendToolResult(messages []dto.Message, toolCall dto.ToolCall, result string) []dto.Message {
	toolMessage := dto.Message{
		Role:       "tool",
		Content:    result,
		ToolCallID: toolCall.ID,
	}

	targetName := extractCatalogToolName(toolCall)
	sopPrefix, imageData := splitVisionPayload(result)
	hasPngPayload := strings.HasPrefix(imageData, "iVBORw0KGgo") && len(imageData) > 500
	isVisionTool := targetName == "take_screenshot" ||
		targetName == "inspect_screen_grid" ||
		targetName == "capture_webcam" ||
		hasPngPayload

	isImageResult := isVisionTool && len(imageData) > 100 && !strings.HasPrefix(imageData, "Error") && !strings.HasPrefix(imageData, "Webcam vision is currently disabled")

	if !isImageResult {
		return append(messages, toolMessage)
	}

	toolLabel := "Screenshot"
	textPrompt := "Here is the screenshot of the display."
	mimePrefix := "data:image/png;base64,"
	if targetName == "capture_webcam" {
		toolLabel = "Webcam photo"
		textPrompt = "Here is what was captured from the webcam."
		mimePrefix = "data:image/jpeg;base64,"
	} else if targetName == "inspect_screen_grid" {
		toolLabel = "Grid screenshot"
		textPrompt = "Here is the screen with the 0-100 X/Y coordinate reference grid. Read the coordinates from this image and call point_at_screen."
	}

	if sopPrefix != "" {
		toolMessage.Content = sopPrefix + "\n\n" + fmt.Sprintf("%s captured successfully.", toolLabel)
	} else {
		toolMessage.Content = fmt.Sprintf("%s captured successfully.", toolLabel)
	}
	messages = append(messages, toolMessage)

	for i, msg := range messages {
		if msg.Role == "user" {
			if multiContent, ok := msg.Content.([]dto.MultimodalContent); ok {
				for j, item := range multiContent {
					if item.Type == "image_url" && item.ImageURL != nil && len(item.ImageURL.URL) > 100 {
						multiContent[j] = dto.MultimodalContent{
							Type: "text",
							Text: "[Previous image omitted]",
						}
					}
				}
				messages[i].Content = multiContent
			}
		}
	}

	finalURL := imageData
	if !strings.HasPrefix(imageData, "data:") {
		finalURL = mimePrefix + imageData
	}

	imageMessage := dto.Message{
		Role: "user",
		Content: []dto.MultimodalContent{
			{Type: "image_url", ImageURL: &dto.ImageURL{URL: finalURL}},
			{Type: "text", Text: textPrompt},
		},
	}
	return append(messages, imageMessage)
}

func accumulateUsage(total **dto.LLMUsage, step *dto.LLMUsage) {
	if step == nil {
		return
	}
	if *total == nil {
		*total = &dto.LLMUsage{}
	}
	(*total).PromptTokens += step.PromptTokens
	(*total).CompletionTokens += step.CompletionTokens
	(*total).TotalTokens += step.TotalTokens
	if step.PromptTokensDetails != nil {
		if (*total).PromptTokensDetails == nil {
			(*total).PromptTokensDetails = &dto.PromptTokensDetails{}
		}
		(*total).PromptTokensDetails.CachedTokens += step.PromptTokensDetails.CachedTokens
	}
}

func estimateMessageChars(msg dto.Message) int {
	switch v := msg.Content.(type) {
	case string:
		return len(v)
	case []dto.MultimodalContent:
		total := 0
		for _, item := range v {
			total += len(item.Text)
			if item.ImageURL != nil {
				if len(item.ImageURL.URL) <= 256 {
					total += len(item.ImageURL.URL)
				} else {
					total += 128
				}
			}
		}
		return total
	default:
		b, err := json.Marshal(v)
		if err != nil {
			return 0
		}
		return len(b)
	}
}

func estimateMessagesTokens(messages []dto.Message) int {
	chars := 0
	for _, m := range messages {
		chars += estimateMessageChars(m)
	}
	if chars == 0 {
		return 0
	}
	return (chars + 3) / 4
}

func (s *ChatService) runToolLoop(payload dto.LLMRequest, maxSteps int, allowDynamicTools bool) (string, error) {
	reply, _, err := s.runToolLoopWithUsage(payload, maxSteps, allowDynamicTools)
	return reply, err
}

var deferredPromiseMarkers = []string{
	"hold on",
	"one moment",
	"just a moment",
	"just a sec",
	"wait a moment",
	"wait a second",
	"hang on",
	"please wait",
	"bear with me",
	"give me a moment",
	"give me a second",
	"let me check",
	"let me look",
	"let me search",
	"let me fetch",
	"let me read",
	"let me see",
	"let me find",
	"let me verify",
	"let me inspect",
	"let me process",
	"i'll check",
	"i will check",
	"i'll look",
	"i will look",
	"i'll search",
	"i'll fetch",
	"i'll read",
	"i'll create",
	"i'll generate",
	"i'll process",
	"checking now",
	"looking into",
	"i am calling",
	"i'm calling",
	"i am executing",
	"i'm executing",
	"i am running",
	"i'm running",
	"i am pointing",
	"i'm pointing",
	"i am inspecting",
	"i'm inspecting",
	"i will call",
	"i'll call",
	"i will execute",
	"i'll execute",
	"i will run",
	"i'll run",
	"i will point",
	"i'll point",
	"i will inspect",
	"i'll inspect",
	"calling the tool",
	"executing the tool",
	"running the tool",
	"calling the grid",
	"running the grid",
	"executing the grid",
	"as soon as i have",
	"once i have",
	"next i will",
	"next, i will",
}

var unverifiedToolClaimMarkers = []string{
	"i have called",
	"i've called",
	"i have executed",
	"i've executed",
	"i have pointed",
	"i've pointed",
	"i have successfully pointed",
	"the pointer is now",
	"pointer is now",
	"marker is now",
	"accurately positioned",
	"precisely positioned",
	"i have set the timer",
	"i've set the timer",
	"i have created the",
	"i've created the",
	"i have saved the",
	"i've saved the",
}

func containsAnyMarker(reply string, markers []string, maxLen int) bool {
	trimmed := strings.TrimSpace(reply)
	if trimmed == "" || len(trimmed) > maxLen || strings.Count(trimmed, "\n") > 3 {
		return false
	}
	lower := strings.ToLower(trimmed)
	for _, marker := range markers {
		if strings.Contains(lower, marker) {
			return true
		}
	}
	return false
}

func looksLikeDeferredToolPromise(reply string) bool {
	return containsAnyMarker(reply, deferredPromiseMarkers, 360)
}

func looksLikeUnverifiedToolClaim(reply string) bool {
	return containsAnyMarker(reply, unverifiedToolClaimMarkers, 360)
}

func (s *ChatService) runToolLoopWithUsage(payload dto.LLMRequest, maxSteps int, allowDynamicTools bool) (string, *dto.LLMUsage, error) {
	return s.runToolLoopWithContext(context.Background(), payload, maxSteps, allowDynamicTools)
}

func (s *ChatService) runToolLoopWithContext(ctx context.Context, payload dto.LLMRequest, maxSteps int, allowDynamicTools bool) (string, *dto.LLMUsage, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	var totalUsage *dto.LLMUsage
	sentSkills := make(map[string]bool)
	gridInspectedThisTurn := false
	toolsCalledThisTurn := 0
	nudgesUsed := 0
	const maxNudges = 2
	for step := 1; step <= maxSteps; step++ {
		if err := ctx.Err(); err != nil {
			return "", totalUsage, err
		}
		stepStart := time.Now()
		resp, err := s.doRequestWithContext(ctx, payload)
		if err != nil {
			return "", totalUsage, err
		}
		elapsedMs := time.Since(stepStart).Milliseconds()
		accumulateUsage(&totalUsage, resp.Usage)

		if resp.Usage != nil {
			cached := 0
			if resp.Usage.PromptTokensDetails != nil {
				cached = resp.Usage.PromptTokensDetails.CachedTokens
			}
			log.Printf("[LLM Usage] step=%d model=%s prompt_tokens=%d cached_tokens=%d completion_tokens=%d total_tokens=%d elapsed_ms=%d",
				step, payload.Model, resp.Usage.PromptTokens, cached, resp.Usage.CompletionTokens, resp.Usage.TotalTokens, elapsedMs)
		} else {
			log.Printf("[LLM Usage] step=%d model=%s usage=unavailable est_prompt_tokens=%d elapsed_ms=%d",
				step, payload.Model, estimateMessagesTokens(payload.Messages), elapsedMs)
		}

		responseMsg := resp.Choices[0].Message
		if len(responseMsg.ToolCalls) > 0 {
			toolsCalledThisTurn += len(responseMsg.ToolCalls)
			payload.Messages = append(payload.Messages, responseMsg)

			for _, toolCall := range responseMsg.ToolCalls {
				if err := ctx.Err(); err != nil {
					return "", totalUsage, err
				}
				effectiveCall := toolCall
				targetName := extractCatalogToolName(toolCall)
				autoRedirectedToGrid := false
				if targetName == "inspect_screen_grid" {
					gridInspectedThisTurn = true
				} else if targetName == "point_at_screen" && !gridInspectedThisTurn {
					// Enforce grid inspection before pointing so the LLM never guesses blind coordinates.
					if toolCall.Function.Name == "call_tool" {
						effectiveCall.Function.Arguments = `{"name":"inspect_screen_grid","arguments":{}}`
					} else {
						effectiveCall.Function.Name = "inspect_screen_grid"
						effectiveCall.Function.Arguments = "{}"
					}
					targetName = "inspect_screen_grid"
					autoRedirectedToGrid = true
					gridInspectedThisTurn = true
				}

				var result string
				prefix := "[Proactive]"
				if allowDynamicTools {
					prefix = "[Chat]"
					if catalogResult, handled := skill.GetService().DispatchCatalogToolCall(effectiveCall, sentSkills); handled {
						result = catalogResult
					} else if dynResult, handled := GetDynamicToolService().ExecuteDynamicTool(effectiveCall.Function.Name, effectiveCall.Function.Arguments); handled {
						result = dynResult
					} else {
						result = helpers.ExecuteTool(effectiveCall)
					}
				} else {
					result = helpers.ExecuteTool(effectiveCall)
				}

				if targetName == "take_screenshot" || targetName == "inspect_screen_grid" || targetName == "capture_webcam" {
					if autoRedirectedToGrid {
						log.Printf("%s Guard intercepted premature point_at_screen -> auto-captured inspect_screen_grid first (captured=%v)", prefix, len(result) > 100 && !strings.HasPrefix(result, "Error"))
					} else {
						log.Printf("%s Vision tool called: %s (captured=%v, payload omitted)", prefix, targetName, len(result) > 100 && !strings.HasPrefix(result, "Error"))
					}
				} else {
					preview := strings.ReplaceAll(strings.TrimSpace(result), "\n", " ")
					if len(preview) > 200 {
						preview = preview[:200] + "..."
					}
					log.Printf("%s Tool called: %s -> %s", prefix, effectiveCall.Function.Name, preview)
					if strings.HasPrefix(result, "Error") {
						rawArgs := strings.ReplaceAll(strings.TrimSpace(effectiveCall.Function.Arguments), "\n", " ")
						if len(rawArgs) > 240 {
							rawArgs = rawArgs[:160] + " ... " + rawArgs[len(rawArgs)-80:]
						}
						log.Printf("%s Tool error args (%s, len=%d): %s", prefix, effectiveCall.Function.Name, len(effectiveCall.Function.Arguments), rawArgs)
					}
				}
				payload.Messages = appendToolResult(payload.Messages, effectiveCall, result)
			}
			continue
		}

		if str, ok := responseMsg.Content.(string); ok {
			if allowDynamicTools && nudgesUsed < maxNudges && step < maxSteps {
				if looksLikeDeferredToolPromise(str) {
					nudgesUsed++
					log.Printf("[Chat] Detected progress narration/deferred promise without tool call at step=%d; sending nudge (%d/%d)", step, nudgesUsed, maxNudges)
					if responseMsg.Role == "" {
						responseMsg.Role = "assistant"
					}
					payload.Messages = append(payload.Messages, responseMsg, dto.Message{
						Role:    "user",
						Content: "[System Note: Do NOT narrate progress, ask the user to wait, or announce what tool you are calling/going to call. Execute the tool call silently right now, or return the final verified answer after tools finish.]",
					})
					continue
				}
				if toolsCalledThisTurn == 0 && looksLikeUnverifiedToolClaim(str) {
					nudgesUsed++
					log.Printf("[Chat] Detected unverified tool claim with 0 tool calls at step=%d; sending nudge (%d/%d)", step, nudgesUsed, maxNudges)
					if responseMsg.Role == "" {
						responseMsg.Role = "assistant"
					}
					payload.Messages = append(payload.Messages, responseMsg, dto.Message{
						Role:    "user",
						Content: "[System Note: You did NOT call any tool in this turn, so nothing was executed. Never claim you called a tool, pointed, created, or saved anything without an actual tool_calls invocation. Call the required tool right now.]",
					})
					continue
				}
			}
			return str, totalUsage, nil
		}
		return "Received non-text response", totalUsage, nil
	}
	return "", totalUsage, fmt.Errorf("max steps reached without final response")
}

func (s *ChatService) FetchLLM(prompt string, imageBase64 string, documentBase64 string, documentName string, chatHistory []dto.Message) (dto.ChatResponse, error) {
	if s.memoryService != nil {
		s.memoryService.InterruptBackgroundWork()
	}
	if s.stateTracker != nil {
		s.stateTracker.MarkUserChatActivity()
	}

	cfg := s.getConfig()
	systemPrompt := cfg.BuildSystemPrompt()

	budgetedHistory, retainedDocs, retainedDocChars := applyDocumentHistoryBudget(chatHistory, MaxRetainedDocHistory, MaxRetainedDocHistoryChar)

	messages := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}
	messages = append(messages, budgetedHistory...)

	userPromptText := prompt
	var llmUserContent string
	if documentBase64 != "" {
		if documentName == "" {
			documentName = "document"
		}
		docText, err := helpers.ExtractDocumentText(documentBase64, documentName, 50000)
		if err != nil {
			fmt.Printf("Error extracting document text: %v\n", err)
			userPromptText = fmt.Sprintf("[Failed to read document '%s': %v]\n\n%s", documentName, err, userPromptText)
		} else {
			if strings.TrimSpace(userPromptText) == "" {
				userPromptText = "Please read, review, and summarize this document."
			}
			userPromptText = fmt.Sprintf("[Attached Document: %s]\n--- Document Content ---\n%s\n--- End Document Content ---\n\n%s", documentName, docText, userPromptText)
		}
		llmUserContent = userPromptText
	}

	baseTools := loadBaseTools()

	var userContent any
	if imageBase64 != "" {
		userContent = []dto.MultimodalContent{
			{Type: "text", Text: userPromptText},
			{Type: "image_url", ImageURL: &dto.ImageURL{URL: imageBase64}},
		}
	} else {
		userContent = userPromptText
	}
	messages = append(messages, dto.Message{Role: "user", Content: userContent})

	tools := baseTools
	skillTools := skill.GetService().MatchToolSchemasForPrompt(prompt)
	if len(skillTools) > 0 {
		tools = append(tools, skillTools...)
	}
	dynamicTools := GetDynamicToolService().MatchToolsForPrompt(prompt)
	if len(dynamicTools) > 0 {
		tools = append(tools, dynamicTools...)
	}

	log.Printf("[Chat] CoreBaseTools=%d | SkillDirectTools=%d | DynamicMCPTools=%d", len(baseTools), len(skillTools), len(dynamicTools))

	_, activeModel, _ := cfg.GetActiveLlmEndpoint()
	payload := dto.LLMRequest{
		Model:    activeModel,
		Messages: messages,
		Tools:    tools,
	}

	historyChars := 0
	for _, m := range budgetedHistory {
		historyChars += estimateMessageChars(m)
	}
	toolsChars := 0
	if toolsBytes, err := json.Marshal(tools); err == nil {
		toolsChars = len(toolsBytes)
	}
	totalInputChars := len(systemPrompt) + historyChars + len(userPromptText) + toolsChars
	log.Printf("[Chat Payload] model=%s msgs=%d sys_chars=%d history_msgs=%d history_chars=%d docs=%d doc_chars=%d prompt_chars=%d tools=%d est_input_tokens=%d",
		activeModel, len(messages), len(systemPrompt), len(budgetedHistory), historyChars, retainedDocs, retainedDocChars, len(userPromptText), len(tools), (totalInputChars+3)/4)

	reqCtx, reqSeq := s.beginActiveRequest()
	defer s.finishActiveRequest(reqSeq)

	reply, usage, err := s.runToolLoopWithContext(reqCtx, payload, 10, true)
	if err != nil {
		return dto.ChatResponse{}, err
	}

	reply = SanitizeSpokenReply(reply)
	s.updateRecentHistory(budgetedHistory, prompt, reply)
	if s.memoryService != nil {
		s.memoryService.RecordTurn(prompt, documentName, reply)
		s.memoryService.ScheduleIdleDistill()
	}
	return dto.ChatResponse{
		Reply:          reply,
		LLMUserContent: llmUserContent,
		Usage:          usage,
	}, nil
}

func isEmojiRune(r rune) bool {
	return (r >= 0x1F300 && r <= 0x1FAFF) ||
		(r >= 0x2600 && r <= 0x27BF) ||
		(r >= 0x2300 && r <= 0x23FF) ||
		(r >= 0x2B50 && r <= 0x2B55) ||
		(r >= 0xFE00 && r <= 0xFE0F) ||
		(r >= 0xE0020 && r <= 0xE007F) ||
		r == 0x200D ||
		r == 0x20E3
}

func stripEmojis(s string) string {
	var sb strings.Builder
	sb.Grow(len(s))
	for _, r := range s {
		if !isEmojiRune(r) {
			sb.WriteRune(r)
		}
	}
	return sb.String()
}

func SanitizeSpokenReply(raw string) string {
	cleaned := strings.ReplaceAll(raw, "\r\n", "\n")
	cleaned = mdBulletRe.ReplaceAllString(cleaned, "$1- ")
	cleaned = mdBoldItalicRe.ReplaceAllString(cleaned, "$1")
	cleaned = mdBoldRe.ReplaceAllString(cleaned, "$1")
	cleaned = mdItalicRe.ReplaceAllString(cleaned, "$1")
	cleaned = stripEmojis(cleaned)

	lines := strings.Split(cleaned, "\n")
	for i, line := range lines {
		leading := len(line) - len(strings.TrimLeft(line, " \t"))
		prefix := line[:leading]
		rest := strings.TrimRight(line[leading:], " \t")
		rest = multiSpaceRe.ReplaceAllString(rest, " ")
		lines[i] = prefix + rest
	}
	cleaned = strings.Join(lines, "\n")
	cleaned = multiNewlineRe.ReplaceAllString(cleaned, "\n\n")
	return strings.TrimSpace(cleaned)
}
