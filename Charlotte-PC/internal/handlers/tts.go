package handlers

import (
	"encoding/base64"
	"Charlotte/internal/services"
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

	// Encode to base64 so frontend can easily use it in an audio tag or fetch
	return base64.StdEncoding.EncodeToString(wavBytes), nil
}
