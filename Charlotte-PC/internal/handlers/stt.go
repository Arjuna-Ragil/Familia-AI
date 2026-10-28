package handlers

import (
	"Charlotte/internal/services"
	"encoding/base64"
	"fmt"
)

type SttHandler struct {
	SttService *services.SttService
}

func NewSttHandler(sttService *services.SttService) *SttHandler {
	return &SttHandler{SttService: sttService}
}

func (h *SttHandler) TranscribeAudio(base64Audio string) (string, error) {
	audioBytes, err := base64.StdEncoding.DecodeString(base64Audio)
	if err != nil {
		return "", fmt.Errorf("failed to decode base64 audio: %w", err)
	}
	return h.SttService.Transcribe(audioBytes)
}

