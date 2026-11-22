package services

import (
	"Familia/internal"
	"Familia/internal/sense"
	"context"
	"fmt"
	"log"
	"runtime"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	proactiveFallbackSnooze   = 10 * time.Minute
	proactiveUserCooldown     = 2 * time.Minute
	proactiveRaceUserCooldown = 30 * time.Second
	proactiveMaxIdleWindow    = 60 * time.Minute
	proactiveDefaultInterval  = 30 * time.Minute
	proactiveMaxUnanswered    = 3
)

// ProactiveService orchestrates the Layer 2 zero-token gatekeeper, single-call LLM evaluation,
// and dynamic snooze scheduling for background check-ins.
type ProactiveService struct {
	cfg             *internal.Config
	followGlobalCfg bool
	chatService     *ChatService
	stateTracker    *sense.StateTracker

	ctx    context.Context
	wakeCh chan struct{}

	mu                   sync.Mutex
	lastProactiveSpokeAt time.Time
	unansweredActCount   int
	nowFn                func() time.Time
	evalMu               sync.Mutex

	emitFn func(event string, data any)
}

func NewProactiveService(cfg *internal.Config, chatService *ChatService, stateTracker *sense.StateTracker) *ProactiveService {
	followGlobal := cfg == nil || cfg == internal.AppConfig
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &ProactiveService{
		cfg:             cfg,
		followGlobalCfg: followGlobal,
		chatService:     chatService,
		stateTracker:    stateTracker,
		wakeCh:          make(chan struct{}, 1),
		nowFn:           time.Now,
	}
}

// SetNowFunc overrides the clock source (used for unit testing).
func (s *ProactiveService) SetNowFunc(fn func() time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if fn != nil {
		s.nowFn = fn
	}
}

func (s *ProactiveService) now() time.Time {
	s.mu.Lock()
	fn := s.nowFn
	s.mu.Unlock()
	if fn != nil {
		return fn()
	}
	return time.Now()
}

// SetEmitFunc overrides Wails event emission (used for unit testing).
func (s *ProactiveService) SetEmitFunc(fn func(event string, data any)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.emitFn = fn
}

func (s *ProactiveService) Start(ctx context.Context) {
	s.mu.Lock()
	s.ctx = ctx
	s.mu.Unlock()

	go s.runLoop(ctx)
}

// NotifyConfigChanged wakes the background timer loop so updated interval or enable flags take effect immediately.
func (s *ProactiveService) NotifyConfigChanged() {
	select {
	case s.wakeCh <- struct{}{}:
	default:
	}
}

// TriggerNow runs a single proactive cycle on demand (gatekeeper + LLM evaluation + optional ACT).
func (s *ProactiveService) TriggerNow() (string, string, error) {
	outcome, msg, _, err := s.runCycle()
	return outcome, msg, err
}

func (s *ProactiveService) getConfig() *internal.Config {
	if s.followGlobalCfg {
		if cfg := internal.GetConfig(); cfg != nil {
			return cfg
		}
	}
	return s.cfg
}

func (s *ProactiveService) isEnabled() bool {
	cfg := s.getConfig()
	return runtime.GOOS == "windows" && cfg != nil && cfg.ProactiveEnabled
}

func (s *ProactiveService) currentInterval() time.Duration {
	cfg := s.getConfig()
	if cfg == nil || cfg.ProactiveIntervalMinutes <= 0 {
		return proactiveDefaultInterval
	}
	return time.Duration(cfg.ProactiveIntervalMinutes) * time.Minute
}

func (s *ProactiveService) silentSnoozeDuration() time.Duration {
	half := s.currentInterval() / 2
	if half < proactiveFallbackSnooze {
		return proactiveFallbackSnooze
	}
	return half
}

func (s *ProactiveService) checkGuardrails() (sense.TemporalContext, string) {
	if runtime.GOOS != "windows" {
		return sense.TemporalContext{}, "unsupported platform (Windows only)"
	}
	cfg := s.getConfig()
	if cfg == nil || !cfg.ProactiveEnabled {
		s.mu.Lock()
		s.unansweredActCount = 0
		s.mu.Unlock()
		return sense.TemporalContext{}, "proactive mode is disabled"
	}
	if s.stateTracker == nil {
		return sense.TemporalContext{}, "state tracker not initialized"
	}

	interaction := s.stateTracker.GetInteractionState()
	if !interaction.LastUserChatAt.IsZero() {
		s.mu.Lock()
		if !s.lastProactiveSpokeAt.IsZero() && interaction.LastUserChatAt.After(s.lastProactiveSpokeAt) {
			s.unansweredActCount = 0
		}
		s.mu.Unlock()
	}

	if interaction.IsTyping || interaction.IsRecording || interaction.IsSpeaking {
		return sense.TemporalContext{}, "user or assistant is currently active"
	}
	if !interaction.LastUserChatAt.IsZero() && s.now().Sub(interaction.LastUserChatAt) < proactiveUserCooldown {
		return sense.TemporalContext{}, "recent user chat cooldown (2m)"
	}

	sensorCtx := s.stateTracker.CaptureAndCompare()
	if sensorCtx.Current.IsScreenLocked {
		return sensorCtx, "screen is locked"
	}

	// Reset unanswered ACT streak once physical input (mouse/keyboard) is observed after our last check-in.
	lastInputAt := sensorCtx.Current.Timestamp.Add(-sensorCtx.Current.IdleDuration)
	s.mu.Lock()
	if s.unansweredActCount > 0 && !s.lastProactiveSpokeAt.IsZero() && !sensorCtx.Current.Timestamp.IsZero() && lastInputAt.After(s.lastProactiveSpokeAt) {
		s.unansweredActCount = 0
	}
	unanswered := s.unansweredActCount
	s.mu.Unlock()

	if unanswered >= proactiveMaxUnanswered {
		return sensorCtx, "waiting for user activity after 3 unanswered check-ins"
	}
	if sensorCtx.Current.IdleDuration > proactiveMaxIdleWindow {
		return sensorCtx, "user idle > 60 minutes"
	}

	return sensorCtx, ""
}

func (s *ProactiveService) checkAntiRace() string {
	if s.stateTracker == nil {
		return ""
	}
	interaction := s.stateTracker.GetInteractionState()
	if interaction.IsTyping || interaction.IsRecording || interaction.IsSpeaking {
		return "user or assistant became active during evaluation"
	}
	if !interaction.LastUserChatAt.IsZero() && s.now().Sub(interaction.LastUserChatAt) < proactiveRaceUserCooldown {
		return "user chatted right before proactive response"
	}
	return ""
}

func (s *ProactiveService) emitProactiveMessage(msg string) {
	payload := map[string]any{
		"message":   msg,
		"timestamp": s.now().UnixMilli(),
	}

	s.mu.Lock()
	emitFn := s.emitFn
	ctx := s.ctx
	s.mu.Unlock()

	if emitFn != nil {
		emitFn("proactive_message", payload)
		return
	}
	if ctx != nil {
		wailsRuntime.EventsEmit(ctx, "proactive_message", payload)
	}
}

func (s *ProactiveService) runCycle() (string, string, time.Duration, error) {
	s.evalMu.Lock()
	defer s.evalMu.Unlock()

	sensorCtx, blockedReason := s.checkGuardrails()
	if blockedReason != "" {
		log.Printf("[Proactive] Blocked by guardrail: %s", blockedReason)
		return "blocked", blockedReason, proactiveFallbackSnooze, nil
	}

	if s.stateTracker != nil {
		inter := s.stateTracker.GetInteractionState()
		cur := sensorCtx.Current
		s.mu.Lock()
		unanswered := s.unansweredActCount
		s.mu.Unlock()
		log.Printf(
			"[Proactive] Sensor Snapshot -> App=%q | Title=%q | Idle=%ds | Locked=%v | Battery=%v(%d%%,charging=%v) | OpenApps=%v | Switched=%v | Streak=%d | UnansweredACT=%d | RecentPattern=(samples=%d dominant=%q switches=%d recent=%v) | Interaction=(typing=%v recording=%v speaking=%v lastUserChat=%s)",
			cur.ProcessName,
			cur.WindowTitle,
			cur.IdleSeconds,
			cur.IsScreenLocked,
			cur.HasBattery,
			cur.BatteryPercent,
			cur.IsCharging,
			cur.OpenApps,
			sensorCtx.AppSwitched,
			sensorCtx.SameAppStreak,
			unanswered,
			sensorCtx.RecentActivity.TotalSamples,
			sensorCtx.RecentActivity.DominantApp,
			sensorCtx.RecentActivity.SwitchCount,
			sensorCtx.RecentActivity.RecentApps,
			inter.IsTyping,
			inter.IsRecording,
			inter.IsSpeaking,
			inter.LastUserChatAt.Format(time.RFC3339),
		)
	}

	if s.chatService == nil {
		return "error", "", proactiveFallbackSnooze, fmt.Errorf("chat service not initialized")
	}

	reply, shouldSpeak, err := s.chatService.EvaluateProactive(sensorCtx)
	if err != nil {
		log.Printf("[Proactive] Evaluation error: %v", err)
		return "error", "", proactiveFallbackSnooze, err
	}

	if !shouldSpeak {
		log.Println("[Proactive] Decision: SILENT (0 context pollution)")
		return "silent", "", s.silentSnoozeDuration(), nil
	}

	if raceReason := s.checkAntiRace(); raceReason != "" {
		log.Printf("[Proactive] Aborted ACT due to anti-race check: %s", raceReason)
		return "blocked", raceReason, proactiveFallbackSnooze, nil
	}

	s.chatService.AppendProactiveReply(reply)

	now := s.now()
	s.mu.Lock()
	s.lastProactiveSpokeAt = now
	s.unansweredActCount++
	unanswered := s.unansweredActCount
	s.mu.Unlock()

	s.emitProactiveMessage(reply)
	log.Printf("[Proactive] Decision: ACT -> emitted proactive message (%d chars, unanswered=%d)", len(reply), unanswered)

	return "spoke", reply, s.currentInterval(), nil
}

func resetTimer(timer *time.Timer, d time.Duration) {
	if !timer.Stop() {
		select {
		case <-timer.C:
		default:
		}
	}
	timer.Reset(d)
}

func (s *ProactiveService) runLoop(ctx context.Context) {
	timer := time.NewTimer(s.nextInitialDelay())
	defer timer.Stop()

	for {
		if !s.isEnabled() {
			// Pause timer while disabled until config changes or app shuts down.
			timer.Stop()
			select {
			case <-ctx.Done():
				return
			case <-s.wakeCh:
				resetTimer(timer, s.currentInterval())
			}
			continue
		}

		select {
		case <-ctx.Done():
			return
		case <-s.wakeCh:
			resetTimer(timer, s.currentInterval())
		case <-timer.C:
			_, _, nextDelay, _ := s.runCycle()
			if nextDelay <= 0 {
				nextDelay = proactiveFallbackSnooze
			}
			timer.Reset(nextDelay)
		}
	}
}

func (s *ProactiveService) nextInitialDelay() time.Duration {
	if !s.isEnabled() {
		return proactiveFallbackSnooze
	}
	return s.currentInterval()
}
