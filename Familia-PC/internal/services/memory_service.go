package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers/memory"
	"Familia/internal/sense"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	defaultIdleDistillDelay = 20 * time.Second
	minDistillUserChars     = 40
	maxTurnTranscriptChars  = 1200
	maxTranscriptChars      = 14000
)

type MemoryStatus struct {
	MemoryEnabled     bool   `json:"memoryEnabled"`
	AutoDistillMemory bool   `json:"autoDistillMemory"`
	MemoryDir         string `json:"memoryDir"`
	PendingSessions   int    `json:"pendingSessions"`
	IsDistilling      bool   `json:"isDistilling"`
	LastDistillInfo   string `json:"lastDistillInfo,omitempty"`
	LastError         string `json:"lastError,omitempty"`
}

type pendingTurn struct {
	Role      string    `json:"role"`
	Content   string    `json:"content"`
	Timestamp time.Time `json:"timestamp"`
}

type pendingSessionData struct {
	SessionID     string        `json:"sessionId"`
	StartedAt     time.Time     `json:"startedAt"`
	LastMessageAt time.Time     `json:"lastMessageAt"`
	Turns         []pendingTurn `json:"turns"`
}

type distillTopicUpdate struct {
	Slug    string `json:"slug"`
	Content string `json:"content"`
}

type flexibleString string

func (f *flexibleString) UnmarshalJSON(data []byte) error {
	trimmed := strings.TrimSpace(string(data))
	if trimmed == "" || trimmed == "null" {
		*f = ""
		return nil
	}
	var s string
	if err := json.Unmarshal(data, &s); err == nil {
		*f = flexibleString(s)
		return nil
	}
	var arr []string
	if err := json.Unmarshal(data, &arr); err == nil {
		*f = flexibleString(strings.Join(arr, "\n"))
		return nil
	}
	return fmt.Errorf("expected string or string array, got %s", trimmed)
}

type distillLLMOutput struct {
	DailyNote      flexibleString       `json:"daily_note"`
	TopicUpdates   []distillTopicUpdate `json:"topic_updates"`
	ProfileContent flexibleString       `json:"profile_content"`
}

type MemoryService struct {
	cfg             *internal.Config
	followGlobalCfg bool
	memoryRoot      string
	httpClient      *http.Client
	stateTracker    *sense.StateTracker
	idleDelay       time.Duration
	nowFn           func() time.Time

	sessionMu      sync.Mutex
	activeSession  *pendingSessionData
	activeFilePath string

	workerMu        sync.Mutex
	appCtx          context.Context
	distillCancel   context.CancelFunc
	isDistilling    bool
	idleTimer       *time.Timer
	lastDistillInfo string
	lastError       string

	distillRunMu sync.Mutex
}

func NewMemoryService(cfg *internal.Config) *MemoryService {
	root, _ := memory.GetBaseDir()
	if cfg == nil {
		return &MemoryService{
			cfg:             internal.GetConfig(),
			followGlobalCfg: true,
			memoryRoot:      root,
			idleDelay:       defaultIdleDistillDelay,
		}
	}
	return &MemoryService{
		cfg:             cfg,
		followGlobalCfg: cfg == internal.AppConfig,
		memoryRoot:      root,
		idleDelay:       defaultIdleDistillDelay,
	}
}

func (s *MemoryService) SetStateTracker(tracker *sense.StateTracker) {
	s.stateTracker = tracker
}

func (s *MemoryService) getConfig() *internal.Config {
	if s.followGlobalCfg {
		if cfg := internal.GetConfig(); cfg != nil {
			return cfg
		}
	}
	if s.cfg != nil {
		return s.cfg
	}
	return internal.GetConfig()
}

func (s *MemoryService) getMemoryRoot() (string, error) {
	if strings.TrimSpace(s.memoryRoot) != "" {
		return s.memoryRoot, nil
	}
	root, err := memory.GetBaseDir()
	if err != nil {
		return "", err
	}
	s.memoryRoot = root
	return root, nil
}

func (s *MemoryService) now() time.Time {
	if s.nowFn != nil {
		return s.nowFn()
	}
	return time.Now()
}

func (s *MemoryService) Start(ctx context.Context) {
	s.workerMu.Lock()
	s.appCtx = ctx
	s.workerMu.Unlock()

	if root, err := s.getMemoryRoot(); err == nil {
		_ = memory.EnsureLayout(root)
	}

	// Delayed startup pass for Cloud mode or already-running external endpoints.
	time.AfterFunc(8*time.Second, func() {
		cfg := s.getConfig()
		if cfg != nil && cfg.MemoryEnabled && cfg.AutoDistillMemory {
			_ = s.DistillPending(true)
		}
	})
}

// NotifyLlamaStarted triggers background distillation once the local llama-server has started.
func (s *MemoryService) NotifyLlamaStarted() {
	cfg := s.getConfig()
	if cfg == nil || !cfg.MemoryEnabled || !cfg.AutoDistillMemory {
		return
	}
	time.AfterFunc(5*time.Second, func() {
		_ = s.DistillPending(true)
	})
}

// NotifyConfigChanged cancels pending background work if disabled, or wakes idle checks if enabled.
func (s *MemoryService) NotifyConfigChanged() {
	cfg := s.getConfig()
	if cfg == nil || !cfg.MemoryEnabled || !cfg.AutoDistillMemory {
		s.InterruptBackgroundWork()
	}
	s.emitStatusUpdate()
}

// InterruptBackgroundWork immediately cancels any active background distillation HTTP call
// and resets the idle timer so user chat requests always get full LLM priority.
func (s *MemoryService) InterruptBackgroundWork() {
	s.workerMu.Lock()
	if s.idleTimer != nil {
		s.idleTimer.Stop()
		s.idleTimer = nil
	}
	cancel := s.distillCancel
	s.workerMu.Unlock()

	if cancel != nil {
		cancel()
	}
}

// ScheduleIdleDistill arms a debounced background distillation check after a chat turn completes.
func (s *MemoryService) ScheduleIdleDistill() {
	cfg := s.getConfig()
	if cfg == nil || !cfg.MemoryEnabled || !cfg.AutoDistillMemory {
		return
	}

	delay := s.idleDelay
	if delay <= 0 {
		delay = defaultIdleDistillDelay
	}

	s.workerMu.Lock()
	if s.idleTimer != nil {
		s.idleTimer.Stop()
	}
	s.idleTimer = time.AfterFunc(delay, func() {
		_ = s.DistillPending(true)
	})
	s.workerMu.Unlock()
}

func randomHex4() string {
	buf := make([]byte, 4)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("%08x", time.Now().UnixNano()&0xffffffff)
	}
	return hex.EncodeToString(buf)
}

func sanitizeTurnText(text string, maxRunes int) string {
	cleaned := strings.TrimSpace(text)
	if cleaned == "" {
		return ""
	}
	if docName, _, _, ok := parseDocumentBlock(cleaned); ok {
		cleaned = replaceDocumentBlock(cleaned, fmt.Sprintf("[Attached Document: %s]", docName))
	}
	runes := []rune(cleaned)
	if maxRunes > 0 && len(runes) > maxRunes {
		return strings.TrimSpace(string(runes[:maxRunes])) + " ...[truncated]"
	}
	return cleaned
}

// RecordTurn appends one user+assistant turn into the active session's crash-safe .pending JSON file.
func (s *MemoryService) RecordTurn(userPrompt, documentName, assistantReply string) {
	cfg := s.getConfig()
	if cfg == nil || !cfg.MemoryEnabled || !cfg.AutoDistillMemory {
		return
	}

	userText := sanitizeTurnText(userPrompt, maxTurnTranscriptChars)
	if strings.TrimSpace(documentName) != "" {
		if userText == "" {
			userText = fmt.Sprintf("[Attached Document: %s]", strings.TrimSpace(documentName))
		} else {
			userText = fmt.Sprintf("[Attached Document: %s] %s", strings.TrimSpace(documentName), userText)
		}
	}
	replyText := sanitizeTurnText(assistantReply, maxTurnTranscriptChars)
	if userText == "" && replyText == "" {
		return
	}

	root, err := s.getMemoryRoot()
	if err != nil {
		return
	}
	if err := memory.EnsureLayout(root); err != nil {
		return
	}

	now := s.now()

	s.sessionMu.Lock()
	defer s.sessionMu.Unlock()

	if s.activeSession == nil {
		id := fmt.Sprintf("session_%s_%s", now.Format("20060102_150405"), randomHex4())
		s.activeSession = &pendingSessionData{
			SessionID:     id,
			StartedAt:     now,
			LastMessageAt: now,
			Turns:         make([]pendingTurn, 0, 8),
		}
		s.activeFilePath = filepath.Join(root, memory.PendingDirName, id+".json")
	}

	if userText != "" {
		s.activeSession.Turns = append(s.activeSession.Turns, pendingTurn{
			Role:      "user",
			Content:   userText,
			Timestamp: now,
		})
	}
	if replyText != "" {
		s.activeSession.Turns = append(s.activeSession.Turns, pendingTurn{
			Role:      "assistant",
			Content:   replyText,
			Timestamp: now,
		})
	}
	s.activeSession.LastMessageAt = now

	raw, err := json.MarshalIndent(s.activeSession, "", "  ")
	if err != nil {
		return
	}
	tmpPath := s.activeFilePath + ".tmp"
	if err := os.WriteFile(tmpPath, raw, 0644); err != nil {
		return
	}
	_ = os.Rename(tmpPath, s.activeFilePath)
}

func (s *MemoryService) rotateActiveSession() {
	s.sessionMu.Lock()
	defer s.sessionMu.Unlock()
	s.activeSession = nil
	s.activeFilePath = ""
}

func (s *MemoryService) listPendingFiles(includeActive bool) ([]string, string) {
	root, err := s.getMemoryRoot()
	if err != nil {
		return nil, ""
	}
	pendingDir := filepath.Join(root, memory.PendingDirName)
	entries, err := os.ReadDir(pendingDir)
	if err != nil {
		return nil, ""
	}

	s.sessionMu.Lock()
	activePath := s.activeFilePath
	s.sessionMu.Unlock()

	var files []string
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := entry.Name()
		if !strings.HasSuffix(name, ".json") {
			continue
		}
		full := filepath.Join(pendingDir, name)
		if !includeActive && activePath != "" && strings.EqualFold(filepath.Clean(full), filepath.Clean(activePath)) {
			continue
		}
		files = append(files, full)
	}
	sort.Strings(files)
	return files, activePath
}

func shouldSkipShortSession(sess *pendingSessionData) bool {
	if sess == nil || len(sess.Turns) < 2 {
		return true
	}
	userChars := 0
	for _, t := range sess.Turns {
		if t.Role == "user" {
			userChars += utf8.RuneCountInString(strings.TrimSpace(t.Content))
		}
	}
	return userChars < minDistillUserChars
}

func formatSessionTranscript(sess *pendingSessionData) string {
	var sb strings.Builder
	for _, t := range sess.Turns {
		label := "User"
		if t.Role == "assistant" {
			label = "Assistant"
		}
		line := fmt.Sprintf("[%s] %s: %s\n", t.Timestamp.Format("15:04"), label, t.Content)
		if sb.Len()+len(line) > maxTranscriptChars {
			sb.WriteString("...[earlier or remaining transcript truncated]\n")
			break
		}
		sb.WriteString(line)
	}
	return strings.TrimSpace(sb.String())
}

func stripMarkdownJSONFences(raw string) string {
	trimmed := strings.TrimSpace(raw)
	trimmed = strings.TrimPrefix(trimmed, "```json")
	trimmed = strings.TrimPrefix(trimmed, "```JSON")
	trimmed = strings.TrimPrefix(trimmed, "```")
	trimmed = strings.TrimSuffix(trimmed, "```")
	return strings.TrimSpace(trimmed)
}

func (s *MemoryService) emitStatusUpdate() {
	internal.EmitEvent("memory_status_updated", s.GetStatus())
}

func (s *MemoryService) GetStatus() MemoryStatus {
	cfg := s.getConfig()
	root, _ := s.getMemoryRoot()
	allPending, _ := s.listPendingFiles(true)

	s.workerMu.Lock()
	distilling := s.isDistilling
	lastInfo := s.lastDistillInfo
	lastErr := s.lastError
	s.workerMu.Unlock()

	return MemoryStatus{
		MemoryEnabled:     cfg != nil && cfg.MemoryEnabled,
		AutoDistillMemory: cfg != nil && cfg.AutoDistillMemory,
		MemoryDir:         root,
		PendingSessions:   len(allPending),
		IsDistilling:      distilling,
		LastDistillInfo:   lastInfo,
		LastError:         lastErr,
	}
}

// DistillPendingNow rotates any active session file and immediately distills all pending sessions.
func (s *MemoryService) DistillPendingNow() (MemoryStatus, error) {
	cfg := s.getConfig()
	if cfg == nil || !cfg.MemoryEnabled {
		return s.GetStatus(), fmt.Errorf("local memory is disabled in Settings")
	}
	s.rotateActiveSession()
	err := s.distillFiles(false, true)
	return s.GetStatus(), err
}

// DistillPending processes past completed .pending session files in background without touching the active session.
func (s *MemoryService) DistillPending(respectChatBusy bool) error {
	return s.distillFiles(respectChatBusy, false)
}

func (s *MemoryService) distillFiles(respectChatBusy, allowWhenAutoOff bool) error {
	s.distillRunMu.Lock()
	defer s.distillRunMu.Unlock()

	cfg := s.getConfig()
	if cfg == nil || !cfg.MemoryEnabled {
		return nil
	}
	if !allowWhenAutoOff && !cfg.AutoDistillMemory {
		return nil
	}

	if respectChatBusy && s.stateTracker != nil {
		st := s.stateTracker.GetInteractionState()
		if st.IsTyping || st.IsRecording || st.IsSpeaking || (!st.LastUserChatAt.IsZero() && s.now().Sub(st.LastUserChatAt) < 25*time.Second) {
			return nil
		}
	}

	files, _ := s.listPendingFiles(false)
	if len(files) == 0 {
		return nil
	}

	root, err := s.getMemoryRoot()
	if err != nil {
		return err
	}
	if err := memory.EnsureLayout(root); err != nil {
		return err
	}

	ctx, cancel := context.WithCancel(context.Background())
	s.workerMu.Lock()
	if s.distillCancel != nil {
		s.distillCancel()
	}
	s.distillCancel = cancel
	s.isDistilling = true
	s.lastError = ""
	s.workerMu.Unlock()
	s.emitStatusUpdate()

	defer func() {
		cancel()
		s.workerMu.Lock()
		s.distillCancel = nil
		s.isDistilling = false
		s.workerMu.Unlock()
		s.emitStatusUpdate()
	}()

	processed := 0
	for _, filePath := range files {
		if ctx.Err() != nil {
			return ctx.Err()
		}

		raw, readErr := os.ReadFile(filePath)
		if readErr != nil {
			continue
		}

		var sess pendingSessionData
		if jsonErr := json.Unmarshal(raw, &sess); jsonErr != nil {
			log.Printf("[Memory] Removing corrupt pending session file %s: %v", filepath.Base(filePath), jsonErr)
			_ = os.Remove(filePath)
			continue
		}

		if shouldSkipShortSession(&sess) {
			log.Printf("[Memory] Skipping short pending session %s (zero-token filter)", filepath.Base(filePath))
			_ = os.Remove(filePath)
			continue
		}

		distilled, callErr := s.callDistillLLM(ctx, cfg, root, &sess)
		if callErr != nil {
			if errors.Is(callErr, context.Canceled) {
				log.Printf("[Memory] Background distillation interrupted by active user chat; keeping %s queued", filepath.Base(filePath))
				return callErr
			}
			s.workerMu.Lock()
			s.lastError = callErr.Error()
			s.workerMu.Unlock()
			log.Printf("[Memory] Distillation paused on %s: %v", filepath.Base(filePath), callErr)
			return callErr
		}

		if ctx.Err() != nil {
			return ctx.Err()
		}

		if writeErr := s.applyDistilledOutput(root, &sess, distilled); writeErr != nil {
			s.workerMu.Lock()
			s.lastError = writeErr.Error()
			s.workerMu.Unlock()
			return writeErr
		}

		_ = os.Remove(filePath)
		processed++
	}

	if processed > 0 {
		info := fmt.Sprintf("Distilled %d session(s) at %s", processed, s.now().Format("15:04"))
		s.workerMu.Lock()
		s.lastDistillInfo = info
		s.lastError = ""
		s.workerMu.Unlock()
		log.Printf("[Memory] %s", info)
	}
	return nil
}

func (s *MemoryService) applyDistilledOutput(root string, sess *pendingSessionData, out *distillLLMOutput) error {
	if out == nil {
		return nil
	}
	if strings.TrimSpace(string(out.DailyNote)) != "" {
		if err := memory.AppendDailyNote(root, sess.StartedAt, sess.LastMessageAt, string(out.DailyNote)); err != nil {
			return err
		}
	}
	for _, topic := range out.TopicUpdates {
		if strings.TrimSpace(topic.Slug) == "" || strings.TrimSpace(topic.Content) == "" {
			continue
		}
		if _, err := memory.SaveOrAppendTopic(root, topic.Slug, topic.Content, "append"); err != nil {
			return err
		}
	}
	if strings.TrimSpace(string(out.ProfileContent)) != "" {
		if err := memory.WriteProfile(root, string(out.ProfileContent)); err != nil {
			return err
		}
	}
	return nil
}

func (s *MemoryService) callDistillLLM(ctx context.Context, cfg *internal.Config, root string, sess *pendingSessionData) (*distillLLMOutput, error) {
	endpointURL, activeModel, apiKey := cfg.GetActiveLlmEndpoint()

	existingTopics := memory.ListTopicSlugs(root)
	existingTopicsText := "(none yet)"
	if len(existingTopics) > 0 {
		existingTopicsText = strings.Join(existingTopics, ", ")
	}

	currentProfile := memory.ReadProfile(root)
	if currentProfile == "" {
		currentProfile = "(empty)"
	}

	systemPrompt := `You are a selective long-term memory distiller for an AI assistant.
Analyze the past conversation transcript and extract ONLY genuinely useful long-term facts.
Return STRICT valid JSON matching this schema (no markdown fences, no commentary):
{
  "daily_note": "string or empty",
  "topic_updates": [{"slug": "lowercase-hyphen-slug", "content": "concise markdown bullet facts"}],
  "profile_content": "string or empty"
}

Rules:
1. All three fields are OPTIONAL. If the session is just small talk, greetings, or generic Q&A with nothing worth remembering, return empty strings and empty array.
2. "daily_note": 1-4 concise bullets summarizing meaningful events, decisions, plans, or tasks discussed in this session.
3. "topic_updates": Only for durable project/domain facts worth organizing under a topic file. Reuse an existing slug if relevant instead of creating duplicates.
4. "profile_content": Focus STRICTLY on how the user communicates and prefers responses (language mix, tone, concise vs detailed, workflow habits). Do NOT copy or repeat the user's name/persona from Settings, and do NOT invent speculative psychology. Only return the FULL merged markdown profile (max 1500 chars) if there is a genuine new/updated communication pattern; otherwise leave "".`

	userPrompt := fmt.Sprintf(
		"Session Started: %s\nExisting Topic Slugs: %s\nCurrent profile.md:\n%s\n\n--- Transcript ---\n%s",
		sess.StartedAt.Format("2006-01-02 15:04"),
		existingTopicsText,
		currentProfile,
		formatSessionTranscript(sess),
	)

	reqPayload := dto.LLMRequest{
		Model: activeModel,
		Messages: []dto.Message{
			{Role: "system", Content: systemPrompt},
			{Role: "user", Content: userPrompt},
		},
	}
	bodyBytes, err := json.Marshal(reqPayload)
	if err != nil {
		return nil, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, endpointURL, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if strings.TrimSpace(apiKey) != "" {
		req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(apiKey))
	}

	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: 45 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("LLM API error %d: %s", resp.StatusCode, strings.TrimSpace(string(respBytes)))
	}

	var llmResp dto.LLMResponse
	if err := json.Unmarshal(respBytes, &llmResp); err != nil {
		return nil, fmt.Errorf("failed parsing distillation LLM envelope: %w", err)
	}
	if len(llmResp.Choices) == 0 {
		return nil, fmt.Errorf("empty choices returned from distillation LLM")
	}

	contentStr, _ := llmResp.Choices[0].Message.Content.(string)
	cleaned := stripMarkdownJSONFences(contentStr)
	if cleaned == "" {
		return &distillLLMOutput{}, nil
	}

	var out distillLLMOutput
	if err := json.Unmarshal([]byte(cleaned), &out); err != nil {
		return nil, fmt.Errorf("failed parsing memory JSON output: %w", err)
	}
	return &out, nil
}
