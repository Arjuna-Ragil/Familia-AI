package services

import (
	"Charlotte/internal"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
)

type SttService struct {
	serverURL string
}

func NewSttService(cfg *internal.Config) *SttService {
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &SttService{
		serverURL: cfg.BaseServerURL + "/api/stt",
	}
}

type sttResponse struct {
	Text  string `json:"text"`
	Error string `json:"error"`
}

func (s *SttService) Transcribe(audioBytes []byte) (string, error) {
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

	req, err := http.NewRequest("POST", s.serverURL, &b)
	if err != nil {
		return "", fmt.Errorf("failed to create request: %w", err)
	}
	req.Header.Set("Content-Type", w.FormDataContentType())

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("request to STT server failed: %w", err)
	}
	defer func(){
		err := resp.Body.Close()
		if err != nil{
			fmt.Println(err)
		}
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
