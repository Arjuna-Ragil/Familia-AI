package services

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
)

type TtsService struct {
	serverURL string
}

func NewTtsService() (*TtsService, error) {
	return &TtsService{
		serverURL: "http://[IP_ADDRESS]:8089/api/tts",
	}, nil
}

func (s *TtsService) Generate(text string) ([]byte, error) {
	payload := map[string]string{
		"text": text,
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("failed to encode request: %w", err)
	}

	resp, err := http.Post(s.serverURL, "application/json", bytes.NewBuffer(body))
	if err != nil {
		return nil, fmt.Errorf("fetch failed: %w", err)
	}
	defer func(){
		err := resp.Body.Close()
		if err != nil{
			fmt.Println("Failed to close response body:", err)
		}
	}()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("server returned status: %d", resp.StatusCode)
	}

	// Read the raw WAV audio bytes returned by the server
	wavBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read audio bytes: %w", err)
	}

	return wavBytes, nil
}
