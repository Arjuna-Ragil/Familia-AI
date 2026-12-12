package services

import (
	"Familia/internal/dto"
	"Familia/internal/helpers/timers"
	"Familia/internal/sense"
	"context"
	"fmt"
	"log"
	"strings"
	"time"
)

// All function only for proactive mode chat, normal chat function is in chat.go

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

func IsSilentDecision(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return true
	}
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

// EvaluateTimerNotification asks the LLM to announce expired or missed timers in character,
// falling back to a concise English alert if the LLM is unavailable or times out.
func (s *ChatService) EvaluateTimerNotification(due []timers.Timer, isMissed bool, now time.Time) string {
	if len(due) == 0 {
		return ""
	}

	fallback := formatTimerFallbackEnglish(due, isMissed, now)
	if s.IsChatBusy() {
		log.Println("[Timer] Chat is busy, using English fallback without competing for LLM slot")
		return fallback
	}
	cfg := s.getConfig()
	if cfg == nil {
		return fallback
	}

	_, activeModel, _ := cfg.GetActiveLlmEndpoint()
	if strings.TrimSpace(activeModel) == "" {
		return fallback
	}

	var details strings.Builder
	if isMissed {
		details.WriteString("[TIMER NOTIFICATION - MISSED WHILE APP WAS CLOSED]\n")
	} else {
		details.WriteString("[TIMER NOTIFICATION - DUE NOW]\n")
	}
	for _, t := range due {
		if isMissed {
			ago := timers.FormatDurationHuman(now.Sub(t.TargetAt))
			fmt.Fprintf(&details, "- Label: %q | Finished %s ago (target was %s)\n",
				t.Label, ago, t.TargetAt.Format("15:04"))
		} else {
			dur := timers.FormatDurationHuman(t.TargetAt.Sub(t.StartedAt))
			fmt.Fprintf(&details, "- Label: %q | Duration: %s\n", t.Label, dur)
		}
	}
	details.WriteString("\nWrite a natural, brief spoken reminder (under 200 characters, no emojis or markdown) telling the user about this.")

	systemPrompt := cfg.BuildSystemPrompt() + "\n--- TIMER ALERT INSTRUCTIONS ---\nDeliver the user's timer/reminder naturally in your persona. Output ONLY the spoken line (under 200 characters, no emojis, no asterisks or markdown)."
	messages := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}
	if recent := s.GetRecentHistory(); len(recent) > 0 {
		messages = append(messages, recent...)
	}
	messages = append(messages, dto.Message{
		Role:    "user",
		Content: details.String(),
	})

	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()

	rawReply, _, err := s.runToolLoopWithContext(ctx, dto.LLMRequest{
		Model:    activeModel,
		Messages: messages,
	}, 1, false)
	if err != nil {
		log.Printf("[Timer] LLM phrasing failed, using English fallback: %v", err)
		return fallback
	}

	cleaned := SanitizeSpokenReply(rawReply)
	if strings.TrimSpace(cleaned) == "" {
		return fallback
	}
	return cleaned
}

func formatTimerFallbackEnglish(due []timers.Timer, isMissed bool, now time.Time) string {
	if len(due) == 1 {
		t := due[0]
		if isMissed {
			ago := timers.FormatDurationHuman(now.Sub(t.TargetAt))
			return fmt.Sprintf("Welcome back! Your timer for %q finished %s ago while the app was closed.", t.Label, ago)
		}
		return fmt.Sprintf("Hey! Your timer for %q is up!", t.Label)
	}

	labels := make([]string, 0, len(due))
	for _, t := range due {
		labels = append(labels, fmt.Sprintf("%q", t.Label))
	}
	joined := strings.Join(labels, ", ")
	if isMissed {
		return fmt.Sprintf("Welcome back! These timers finished while the app was closed: %s.", joined)
	}
	return fmt.Sprintf("Hey! These timers are up: %s.", joined)
}
