package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"Familia/internal/sense"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"
)

const MaxRecentHistory = 6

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
	historyMu       sync.RWMutex
	recentHistory   []dto.Message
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

func (s *ChatService) getConfig() *internal.Config {
	if s.followGlobalCfg {
		if cfg := internal.GetConfig(); cfg != nil {
			return cfg
		}
	}
	return s.cfg
}

// GetRecentHistory returns a copy of the latest sliding-window chat messages.
func (s *ChatService) GetRecentHistory() []dto.Message {
	s.historyMu.RLock()
	defer s.historyMu.RUnlock()
	if len(s.recentHistory) == 0 {
		return nil
	}
	out := make([]dto.Message, len(s.recentHistory))
	copy(out, s.recentHistory)
	return out
}

// AppendProactiveReply stores a delivered proactive message into the sliding-window history.
func (s *ChatService) AppendProactiveReply(reply string) {
	if strings.TrimSpace(reply) == "" {
		return
	}
	s.historyMu.Lock()
	defer s.historyMu.Unlock()
	s.recentHistory = append(s.recentHistory, dto.Message{
		Role:    "assistant",
		Content: reply,
	})
	if len(s.recentHistory) > MaxRecentHistory {
		s.recentHistory = s.recentHistory[len(s.recentHistory)-MaxRecentHistory:]
	}
}

func (s *ChatService) updateRecentHistory(chatHistory []dto.Message, userPrompt, assistantReply string) {
	combined := make([]dto.Message, 0, len(chatHistory)+2)
	for _, m := range chatHistory {
		if m.Role == "user" || m.Role == "assistant" {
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

func (s *ChatService) doRequest(payload dto.LLMRequest) (*dto.LLMResponse, error) {
	jsonBody, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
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

	client := &http.Client{Timeout: 3 * time.Minute}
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
	fileBytes, err := os.ReadFile("tools/tools.json")
	if err != nil {
		helpers.EnsureToolsDirectory()
		fileBytes, err = os.ReadFile("tools/tools.json")
		if err != nil {
			fileBytes = helpers.GetDefaultToolsBytes()
		}
	}

	var tools []dto.Tool
	if err := json.Unmarshal(fileBytes, &tools); err != nil {
		_ = json.Unmarshal(helpers.GetDefaultToolsBytes(), &tools)
	}
	return tools
}

func FilterProactiveVisionTools(tools []dto.Tool, webcamEnabled bool) []dto.Tool {
	filtered := make([]dto.Tool, 0, 2)
	for _, t := range tools {
		switch t.Function.Name {
		case "take_screenshot":
			filtered = append(filtered, t)
		case "capture_webcam":
			if webcamEnabled {
				filtered = append(filtered, t)
			}
		}
	}
	return filtered
}

func appendToolResult(messages []dto.Message, toolCall dto.ToolCall, result string) []dto.Message {
	toolMessage := dto.Message{
		Role:       "tool",
		Content:    result,
		ToolCallID: toolCall.ID,
	}

	isVisionTool := toolCall.Function.Name == "take_screenshot" || toolCall.Function.Name == "capture_webcam"
	isImageResult := isVisionTool && len(result) > 100 && !strings.HasPrefix(result, "Error") && !strings.HasPrefix(result, "Webcam vision is currently disabled")

	if !isImageResult {
		return append(messages, toolMessage)
	}

	toolLabel := "Screenshot"
	textPrompt := "Here is the screenshot of the display."
	mimePrefix := "data:image/png;base64,"
	if toolCall.Function.Name == "capture_webcam" {
		toolLabel = "Webcam photo"
		textPrompt = "Here is what was captured from the webcam."
		mimePrefix = "data:image/jpeg;base64,"
	}

	toolMessage.Content = fmt.Sprintf("%s captured successfully.", toolLabel)
	messages = append(messages, toolMessage)

	for i, msg := range messages {
		if msg.Role == "user" {
			if multiContent, ok := msg.Content.([]dto.MultimodalContent); ok {
				for j, item := range multiContent {
					if item.Type == "image_url" && len(item.ImageURL.URL) > 100 {
						multiContent[j].ImageURL.URL = "data:image/jpeg;base64,[PREVIOUS_IMAGE_REMOVED]"
					}
				}
				messages[i].Content = multiContent
			}
		}
	}

	finalURL := result
	if !strings.HasPrefix(result, "data:") {
		finalURL = mimePrefix + result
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

func (s *ChatService) runToolLoop(payload dto.LLMRequest, maxSteps int, allowDynamicTools bool) (string, error) {
	for step := 1; step <= maxSteps; step++ {
		resp, err := s.doRequest(payload)
		if err != nil {
			return "", err
		}

		responseMsg := resp.Choices[0].Message
		if len(responseMsg.ToolCalls) > 0 {
			payload.Messages = append(payload.Messages, responseMsg)

			for _, toolCall := range responseMsg.ToolCalls {
				var result string
				prefix := "[Proactive]"
				if allowDynamicTools {
					prefix = "[Chat]"
					if dynResult, handled := GetDynamicToolService().ExecuteDynamicTool(toolCall.Function.Name, toolCall.Function.Arguments); handled {
						result = dynResult
					} else {
						result = helpers.ExecuteTool(toolCall)
					}
				} else {
					result = helpers.ExecuteTool(toolCall)
				}

				if toolCall.Function.Name == "take_screenshot" || toolCall.Function.Name == "capture_webcam" {
					log.Printf("%s Vision tool called: %s (captured=%v, payload omitted)", prefix, toolCall.Function.Name, len(result) > 100 && !strings.HasPrefix(result, "Error"))
				} else {
					preview := strings.ReplaceAll(strings.TrimSpace(result), "\n", " ")
					if len(preview) > 200 {
						preview = preview[:200] + "..."
					}
					log.Printf("%s Tool called: %s -> %s", prefix, toolCall.Function.Name, preview)
					if strings.HasPrefix(result, "Error") {
						rawArgs := strings.ReplaceAll(strings.TrimSpace(toolCall.Function.Arguments), "\n", " ")
						if len(rawArgs) > 240 {
							rawArgs = rawArgs[:160] + " ... " + rawArgs[len(rawArgs)-80:]
						}
						log.Printf("%s Tool error args (%s, len=%d): %s", prefix, toolCall.Function.Name, len(toolCall.Function.Arguments), rawArgs)
					}
				}
				payload.Messages = appendToolResult(payload.Messages, toolCall, result)
			}
			continue
		}

		if str, ok := responseMsg.Content.(string); ok {
			return str, nil
		}
		return "Received non-text response", nil
	}
	return "", fmt.Errorf("max steps reached without final response")
}

func (s *ChatService) FetchLLM(prompt string, imageBase64 string, documentBase64 string, documentName string, chatHistory []dto.Message) (string, error) {
	if s.stateTracker != nil {
		s.stateTracker.MarkUserChatActivity()
	}

	cfg := s.getConfig()
	systemPrompt := cfg.BuildSystemPrompt()

	messages := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}
	messages = append(messages, chatHistory...)

	userPromptText := prompt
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
	}

	baseTools := loadBaseTools()
	skillRes := GetSkillService().ResolveTurn(prompt, baseTools, cfg.FocusFolder)

	if skillRes.SkillGuidance != "" {
		userPromptText = skillRes.SkillGuidance + "\n\n[USER MESSAGE]\n" + userPromptText
	}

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

	tools := skillRes.Tools
	dynamicTools := GetDynamicToolService().MatchToolsForPrompt(prompt)
	if len(dynamicTools) > 0 {
		tools = append(tools, dynamicTools...)
	}

	log.Printf("[Chat] Active skills=%v | CoreTools=%d | BaseToolsSent=%d | DynamicTools=%d",
		skillRes.ActiveSkills, skillRes.CoreToolCount, skillRes.TotalToolCount, len(dynamicTools))

	_, activeModel, _ := cfg.GetActiveLlmEndpoint()
	payload := dto.LLMRequest{
		Model:    activeModel,
		Messages: messages,
		Tools:    tools,
	}

	reply, err := s.runToolLoop(payload, 10, true)
	if err != nil {
		return "", err
	}

	reply = SanitizeSpokenReply(reply)
	s.updateRecentHistory(chatHistory, prompt, reply)
	return reply, nil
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

// SanitizeSpokenReply strips markdown asterisk emphasis/bullets and Unicode emojis
// while preserving intentional '*' usage such as multiplication (a * b) or pointers (*http.Request).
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

func IsSilentDecision(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return true
	}
	// Strictly match uppercase SILENT so lowercase "silent" in normal dialogue never triggers a false abort.
	return trimmed == "SILENT" ||
		trimmed == "SILENT." ||
		strings.HasPrefix(trimmed, "SILENT ") ||
		strings.HasPrefix(trimmed, "SILENT\n")
}

func formatProactiveSensorPrompt(sensorCtx sense.TemporalContext) string {
	cur := sensorCtx.Current
	var sb strings.Builder

	sb.WriteString("[PROACTIVE HEARTBEAT OBSERVATION - INTERNAL TELEMETRY]\n")
	fmt.Fprintf(&sb, "Local Time: %s\n", cur.Timestamp.Format("2006-01-02 15:04 MST (Monday)"))
	fmt.Fprintf(&sb, "Focused Process: %s\n", fallbackText(cur.ProcessName, "unknown"))
	fmt.Fprintf(&sb, "Window Title: %s\n", fallbackText(cur.WindowTitle, "unknown"))
	fmt.Fprintf(&sb, "Idle Time (no mouse/keyboard input): %d seconds\n", cur.IdleSeconds)

	if len(cur.OpenApps) > 0 {
		fmt.Fprintf(&sb, "Open Desktop Apps: %s\n", strings.Join(cur.OpenApps, ", "))
	}
	if sensorCtx.Previous != nil {
		fmt.Fprintf(&sb, "Previous Check App: %s (Switched: %v | SameAppStreak: %d checks)\n",
			fallbackText(sensorCtx.Previous.ProcessName, "unknown"), sensorCtx.AppSwitched, sensorCtx.SameAppStreak)
	}
	if sensorCtx.RecentActivity.TotalSamples > 0 {
		fmt.Fprintf(&sb, "Recent App Pattern (%d samples, every 2m): Dominant=%s | Switches=%d | Recent=%s\n",
			sensorCtx.RecentActivity.TotalSamples,
			fallbackText(sensorCtx.RecentActivity.DominantApp, "unknown"),
			sensorCtx.RecentActivity.SwitchCount,
			strings.Join(sensorCtx.RecentActivity.RecentApps, ", "))
	}
	if cur.HasBattery {
		fmt.Fprintf(&sb, "Battery: %d%% (Charging: %v)\n", cur.BatteryPercent, cur.IsCharging)
	}

	sb.WriteString("\nDecide whether to initiate a warm, natural greeting or stay silent based on this context and recent conversation.")
	return sb.String()
}

func fallbackText(val, fallback string) string {
	if strings.TrimSpace(val) == "" {
		return fallback
	}
	return val
}

// EvaluateProactive runs a single-call background evaluation using recent chat context, Layer 1 sensors, and vision tools.
// Returns (reply, shouldSpeak, err); when shouldSpeak is false, the decision was SILENT and history was untouched.
func (s *ChatService) EvaluateProactive(sensorCtx sense.TemporalContext) (string, bool, error) {
	cfg := s.getConfig()
	systemPrompt := cfg.BuildSystemPrompt() + `
--- PROACTIVE MODE INSTRUCTIONS ---
You are running a quiet proactive check-in. You are NOT replying to a user prompt; you are deciding whether to naturally initiate a brief, caring, or context-aware remark.
1. Default to staying quiet if the user appears deeply focused, there is nothing meaningful to add, or you already greeted recently without new context.
2. If you want to peek at what is on the screen (take_screenshot) or check on the user via webcam (capture_webcam, if available) before deciding, you may call that tool first.
3. If you decide NOT to speak, reply ONLY with the exact uppercase word: SILENT
4. If you decide to speak, write ONLY your natural conversational opening line (under 200 characters, no emojis, no asterisks or markdown). Do NOT include meta-commentary.
`

	messages := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}
	recent := s.GetRecentHistory()
	if len(recent) > 0 {
		messages = append(messages, recent...)
	}
	sensorPrompt := formatProactiveSensorPrompt(sensorCtx)
	messages = append(messages, dto.Message{
		Role:    "user",
		Content: sensorPrompt,
	})

	visionTools := FilterProactiveVisionTools(loadBaseTools(), cfg.WebcamEnabled)
	_, activeModel, _ := cfg.GetActiveLlmEndpoint()

	toolNames := make([]string, 0, len(visionTools))
	for _, t := range visionTools {
		if t.Function != nil {
			toolNames = append(toolNames, t.Function.Name)
		}
	}
	log.Printf("[Proactive] Evaluating LLM (model=%s, recentHistory=%d msgs, tools=%v)\n%s", activeModel, len(recent), toolNames, sensorPrompt)

	payload := dto.LLMRequest{
		Model:    activeModel,
		Messages: messages,
		Tools:    visionTools,
	}

	rawReply, err := s.runToolLoop(payload, 3, false)
	if err != nil {
		return "", false, err
	}

	log.Printf("[Proactive] Raw LLM reply: %q", rawReply)

	if IsSilentDecision(rawReply) {
		return "", false, nil
	}
	return SanitizeSpokenReply(rawReply), true, nil
}
