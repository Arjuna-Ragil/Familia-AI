package tts

import (
	"fmt"

	sherpa_onnx "github.com/k2-fsa/sherpa-onnx-go-linux"
)

type TtsService struct {
	tts *sherpa_onnx.OfflineTts
}

func NewTtsService() (*TtsService, error) {
	config := sherpa_onnx.OfflineTtsConfig{
		Model: sherpa_onnx.OfflineTtsModelConfig{
			Kokoro: sherpa_onnx.OfflineTtsKokoroModelConfig{
				Model:   "kokoro-multi-lang-v1_0/model.onnx",
				Voices:  "kokoro-multi-lang-v1_0/voices.bin",
				Tokens:  "kokoro-multi-lang-v1_0/tokens.txt",
				DataDir: "kokoro-multi-lang-v1_0/espeak-ng-data",
				Lexicon: "kokoro-multi-lang-v1_0/lexicon-us-en.txt,kokoro-multi-lang-v1_0/lexicon-gb-en.txt",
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

func (s *TtsService) Generate(text string, sid int) ([]float32, int, error) {
	audio := s.tts.Generate(text, sid, 1.0)
	if audio == nil {
		return nil, 0, fmt.Errorf("failed to generate audio")
	}
	return audio.Samples, audio.SampleRate, nil
}