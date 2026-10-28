package stt

import (
	"bytes"
	"context"
	"encoding/binary"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"

	sherpa_onnx "github.com/k2-fsa/sherpa-onnx-go-linux"
)

type SttService struct {
	recognizer *sherpa_onnx.OfflineRecognizer
}

func NewSttService() (*SttService, error) {
	encoder := "sherpa-onnx-whisper-tiny/tiny-encoder.int8.onnx"
	if _, err := os.Stat(encoder); os.IsNotExist(err) {
		encoder = "sherpa-onnx-whisper-tiny/tiny-encoder.onnx"
	}

	decoder := "sherpa-onnx-whisper-tiny/tiny-decoder.int8.onnx"
	if _, err := os.Stat(decoder); os.IsNotExist(err) {
		decoder = "sherpa-onnx-whisper-tiny/tiny-decoder.onnx"
	}

	tokens := "sherpa-onnx-whisper-tiny/tiny-tokens.txt"
	if _, err := os.Stat(tokens); os.IsNotExist(err) {
		tokens = "sherpa-onnx-whisper-tiny/tokens.txt"
	}

	config := sherpa_onnx.OfflineRecognizerConfig{
		ModelConfig: sherpa_onnx.OfflineModelConfig{
			Whisper: sherpa_onnx.OfflineWhisperModelConfig{
				Encoder:  encoder,
				Decoder:  decoder,
				Language: "", // auto-detect language (supports Indonesian & English)
				Task:     "transcribe",
			},
			Tokens:     tokens,
			NumThreads: 4,
			Debug:      0,
			Provider:   "cpu",
			ModelType:  "whisper",
		},
	}

	recognizer := sherpa_onnx.NewOfflineRecognizer(&config)
	if recognizer == nil {
		return nil, fmt.Errorf("failed to initialize sherpa-onnx offline recognizer")
	}

	return &SttService{
		recognizer: recognizer,
	}, nil
}

// Transcribe menerima byte audio (WebM, OGG, WAV, dll) dan mengembalikannya sebagai teks transkripsi.
func (s *SttService) Transcribe(ctx context.Context, audioBytes []byte) (string, error) {
	ctxTimeout, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	// 1. Convert raw audio (WebM, Opus, MP4, WAV) ke 16kHz mono raw PCM via ffmpeg
	samples, err := convertAudioToSamples(ctxTimeout, audioBytes)
	if err != nil {
		return "", fmt.Errorf("audio conversion error: %w", err)
	}

	if len(samples) == 0 {
		return "", fmt.Errorf("no audio samples decoded")
	}

	// 2. Decode audio menggunakan sherpa-onnx whisper stream
	stream := sherpa_onnx.NewOfflineStream(s.recognizer)
	defer sherpa_onnx.DeleteOfflineStream(stream)

	stream.AcceptWaveform(16000, samples)
	s.recognizer.Decode(stream)

	result := stream.GetResult()
	if result == nil {
		return "", fmt.Errorf("failed to retrieve transcription result")
	}

	return strings.TrimSpace(result.Text), nil
}

func convertAudioToSamples(ctx context.Context, audioBytes []byte) ([]float32, error) {
	cmd := exec.CommandContext(ctx, "ffmpeg", "-i", "pipe:0", "-f", "s16le", "-ar", "16000", "-ac", "1", "pipe:1")
	cmd.Stdin = bytes.NewReader(audioBytes)

	var stdout bytes.Buffer
	var stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	if err := cmd.Run(); err != nil {
		errMsg := strings.TrimSpace(stderr.String())
		if errMsg != "" {
			return nil, fmt.Errorf("ffmpeg error: %s (%w)", errMsg, err)
		}
		return nil, fmt.Errorf("ffmpeg execution failed: %w", err)
	}

	pcmBytes := stdout.Bytes()
	if len(pcmBytes) < 2 {
		return nil, fmt.Errorf("empty audio output from ffmpeg")
	}

	numSamples := len(pcmBytes) / 2
	samples := make([]float32, numSamples)
	for i := 0; i < numSamples; i++ {
		val := int16(binary.LittleEndian.Uint16(pcmBytes[i*2:]))
		samples[i] = float32(val) / 32768.0
	}

	return samples, nil
}

