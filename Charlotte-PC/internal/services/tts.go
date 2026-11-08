package services

import (
	"Charlotte/internal"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type TtsRequest struct {
	Text string `json:"text"`
	Sid  int    `json:"sid"`
}

type TtsService struct {
	cfg *internal.Config
}

func NewTtsService(cfg *internal.Config) (*TtsService, error) {
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &TtsService{
		cfg: cfg,
	}, nil
}

func (s *TtsService) Generate(text string, sid int) ([]byte, error) {
	cfg := internal.GetConfig()
	if cfg == nil {
		cfg = s.cfg
	}

	if sid < 0 && cfg != nil {
		sid = cfg.TtsSid
	}

	payload := TtsRequest{
		Text: text,
		Sid:  sid,
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("failed to encode request: %w", err)
	}

	endpoint := strings.TrimRight(cfg.BaseServerURL, "/") + "/api/tts"

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Post(endpoint, "application/json", bytes.NewBuffer(body))
	if err != nil {
		return nil, fmt.Errorf("fetch failed: %w", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode != http.StatusOK {
		respBody, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("server returned status %d: %s", resp.StatusCode, string(respBody))
	}

	wavBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read audio bytes: %w", err)
	}

	return wavBytes, nil
}
