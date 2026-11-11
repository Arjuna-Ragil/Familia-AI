package services

import (
	"Familia/internal"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"strings"
	"time"
)

type SttService struct {
	cfg *internal.Config
}

func NewSttService(cfg *internal.Config) *SttService {
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &SttService{
		cfg: cfg,
	}
}

func (s *SttService) getEndpoint() string {
	cfg := internal.GetConfig()
	if cfg == nil {
		cfg = s.cfg
	}

	baseURL := ""
	if cfg != nil {
		baseURL = strings.TrimSpace(cfg.BaseServerURL)
	}
	if baseURL == "" {
		baseURL = "http://localhost:8081"
	}
	if !strings.HasPrefix(baseURL, "http://") && !strings.HasPrefix(baseURL, "https://") {
		baseURL = "http://" + baseURL
	}
	return strings.TrimRight(baseURL, "/") + "/api/stt"
}

type sttResponse struct {
	Text  string `json:"text"`
	Error string `json:"error"`
}

func (s *SttService) Transcribe(audioBytes []byte) (string, error) {
	endpoint := s.getEndpoint()

	var b bytes.Buffer
	w := multipart.NewWriter(&b)

	fw, err := w.CreateFormFile("audio", "audio.webm")
	if err != nil {
		return "", fmt.Errorf("failed to create form file: %w", err)
	}
	if _, err := fw.Write(audioBytes); err != nil {
		return "", fmt.Errorf("failed to write audio data: %w", err)
	}
	if err := w.Close(); err != nil {
		return "", fmt.Errorf("failed to close multipart writer: %w", err)
	}

	req, err := http.NewRequest("POST", endpoint, &b)
	if err != nil {
		return "", fmt.Errorf("failed to create request: %w", err)
	}
	req.Header.Set("Content-Type", w.FormDataContentType())

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("request to STT server (%s) failed: %w", endpoint, err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", fmt.Errorf("failed to read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("STT server error (%d): %s", resp.StatusCode, string(body))
	}

	var res sttResponse
	if err := json.Unmarshal(body, &res); err != nil {
		return string(body), nil
	}

	if res.Error != "" {
		return "", fmt.Errorf("%s", res.Error)
	}

	return res.Text, nil
}
