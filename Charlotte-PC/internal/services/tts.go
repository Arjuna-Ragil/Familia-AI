//go:build !bindings

package services

import (
	"fmt"

	sherpa_onnx "github.com/k2-fsa/sherpa-onnx-go/sherpa_onnx"
)

type TtsService struct {
	tts *sherpa_onnx.OfflineTts
}

func NewTtsService() (*TtsService, error) {
	config := sherpa_onnx.OfflineTtsConfig{
		Model: sherpa_onnx.OfflineTtsModelConfig{
			Kokoro: sherpa_onnx.OfflineTtsKokoroModelConfig{
				Model:   "kokoro-en-v0_19/model.onnx",
				Voices:  "kokoro-en-v0_19/voices.bin",
				Tokens:  "kokoro-en-v0_19/tokens.txt",
				DataDir: "kokoro-en-v0_19/espeak-ng-data",
			},
			NumThreads: 4,
			Debug:      0,
			Provider:   "cpu",
		},
		MaxNumSentences: 1,
	}

	tts := sherpa_onnx.NewOfflineTts(&config)
	if tts == nil {
		return nil, fmt.Errorf("failed to initialize sherpa-onnx tts")
	}

	return &TtsService{
		tts: tts,
	}, nil
}

func (s *TtsService) Generate(text string) ([]float32, int, error) {
	// Generate audio using default voice id 0 (or specify a voice)
	audio := s.tts.Generate(text, 0, 1.0)
	if audio == nil {
		return nil, 0, fmt.Errorf("failed to generate audio")
	}
	return audio.Samples, audio.SampleRate, nil
}
