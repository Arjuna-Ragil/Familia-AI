package handlers

import (
	"Familia/internal/services"
	"encoding/base64"
)

type TtsHandler struct {
	TtsService *services.TtsService
}

func NewTtsHandler(ttsService *services.TtsService) *TtsHandler {
	return &TtsHandler{
		TtsService: ttsService,
	}
}

func (h *TtsHandler) GenerateAudio(text string, sid int) (string, error) {
	wavBytes, err := h.TtsService.Generate(text, sid)
	if err != nil {
		return "", err
	}

	return base64.StdEncoding.EncodeToString(wavBytes), nil
}

func (h *TtsHandler) CancelAudio() {
	if h.TtsService != nil {
		h.TtsService.CancelCurrent()
	}
}
