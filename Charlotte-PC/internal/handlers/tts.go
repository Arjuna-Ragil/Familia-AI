package handlers

import (
	"Charlotte/internal/dto"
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

func (h *TtsHandler) GenerateAudio(text string) (*dto.TtsResponse, error) {
	samples, sampleRate, err := h.TtsService.Generate(text)
	if err != nil {
		return nil, err
	}

	return &dto.TtsResponse{
		Audio:      samples,
		SampleRate: sampleRate,
	}, nil
}
