package services

import (
	"context"
	"log"
	"sync"
	"time"

	"Familia/internal"
	"Familia/internal/helpers/timers"
)

const timerPollInterval = 30 * time.Second

// TimerService checks persistent timers every 30s and announces missed timers on startup.
type TimerService struct {
	chatService *ChatService

	mu     sync.Mutex
	emitFn func(event string, data any)
}

func NewTimerService(chatService *ChatService) *TimerService {
	return &TimerService{
		chatService: chatService,
	}
}

func (s *TimerService) SetEmitFunc(fn func(event string, data any)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.emitFn = fn
}

func (s *TimerService) Start(ctx context.Context) {
	if ctx == nil {
		ctx = context.Background()
	}

	go func() {
		// Brief delay on startup so the frontend event listener is mounted before missed-timer alerts fire.
		select {
		case <-ctx.Done():
			return
		case <-time.After(3 * time.Second):
		}

		s.checkTimers(ctx, true)

		ticker := time.NewTicker(timerPollInterval)
		defer ticker.Stop()

		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				s.checkTimers(ctx, false)
			}
		}
	}()
}

func (s *TimerService) checkTimers(ctx context.Context, isStartup bool) {
	now := time.Now()
	expired, err := timers.PopExpiredTimers(now)
	if err != nil {
		log.Printf("[Timer] Failed checking timers: %v", err)
		return
	}
	if len(expired) == 0 {
		return
	}

	// Wait until any active user chat finishes so timer alerts never collide with in-flight chat/TTS.
	if s.chatService != nil && s.chatService.IsChatBusy() {
		pollTicker := time.NewTicker(1 * time.Second)
		for s.chatService.IsChatBusy() {
			select {
			case <-ctx.Done():
				pollTicker.Stop()
				return
			case <-pollTicker.C:
			}
		}
		pollTicker.Stop()
	}

	var msg string
	if s.chatService != nil {
		msg = s.chatService.EvaluateTimerNotification(expired, isStartup, time.Now())
		s.chatService.AppendProactiveReply(msg)
	} else {
		msg = formatTimerFallbackEnglish(expired, isStartup, time.Now())
	}

	if msg == "" {
		return
	}

	payload := map[string]any{
		"message":   msg,
		"timestamp": now.UnixMilli(),
		"force":     true,
		"source":    "timer",
	}

	s.mu.Lock()
	emitFn := s.emitFn
	s.mu.Unlock()

	if emitFn != nil {
		emitFn("proactive_message", payload)
		return
	}
	internal.EmitEvent("proactive_message", payload)
}
