package handlers

import (
	"Familia/internal/sense"
	"Familia/internal/services"
	"runtime"
)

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

