package handlers

import (
	"Familia/internal/sense"
	"Familia/internal/services"
	"fmt"
	"runtime"
)

// ProactiveHandler exposes platform support, user interaction signals, and sensor diagnostics to Wails.
type ProactiveHandler struct {
	tracker          *sense.StateTracker
	proactiveService *services.ProactiveService
}

func NewProactiveHandler(tracker *sense.StateTracker) *ProactiveHandler {
	return &ProactiveHandler{
		tracker: tracker,
	}
}

func (h *ProactiveHandler) SetProactiveService(proactiveService *services.ProactiveService) {
	h.proactiveService = proactiveService
}

func (h *ProactiveHandler) IsPlatformSupported() bool {
	return runtime.GOOS == "windows"
}

func (h *ProactiveHandler) UpdateInteractionState(isTyping, isRecording, isSpeaking bool) {
	if h.tracker != nil {
		h.tracker.UpdateInteraction(isTyping, isRecording, isSpeaking)
	}
}

// TriggerProactiveCheckNow runs a manual proactive evaluation cycle for testing/diagnostics.
func (h *ProactiveHandler) TriggerProactiveCheckNow() (string, error) {
	if h.proactiveService == nil {
		return "", fmt.Errorf("proactive service is not initialized")
	}

	outcome, msg, err := h.proactiveService.TriggerNow()
	if err != nil {
		return fmt.Sprintf("Error: %v", err), err
	}

	switch outcome {
	case "spoke":
		return fmt.Sprintf("Spoke: %s", msg), nil
	case "silent":
		return "SILENT (no message sent)", nil
	case "blocked":
		return fmt.Sprintf("Blocked by guardrail: %s", msg), nil
	default:
		return fmt.Sprintf("%s: %s", outcome, msg), nil
	}
}

func (h *ProactiveHandler) GetDebugSensorSnapshot() sense.TemporalContext {
	if h.tracker == nil {
		return sense.TemporalContext{}
	}
	return h.tracker.CaptureAndCompare()
}

func (h *ProactiveHandler) GetDebugInteractionState() sense.UserInteractionState {
	if h.tracker == nil {
		return sense.UserInteractionState{}
	}
	return h.tracker.GetInteractionState()
}

