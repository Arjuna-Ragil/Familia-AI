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
	cfg             *internal.Config
	followGlobalCfg bool
	httpClient      *http.Client
}

func NewSttService(cfg *internal.Config) *SttService {
	followGlobal := cfg == nil || cfg == internal.AppConfig
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &SttService{
		cfg:             cfg,
		followGlobalCfg: followGlobal,
	}
}

func (s *SttService) getConfig() *internal.Config {
	if s.followGlobalCfg {
		if cfg := internal.GetConfig(); cfg != nil {
			return cfg
		}
	}
	if s.cfg != nil {
		return s.cfg
	}
	return internal.GetConfig()
}

func (s *SttService) getServerEndpoint(cfg *internal.Config) string {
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

func detectAudioFileName(audioBytes []byte) string {
	if len(audioBytes) >= 12 && string(audioBytes[:4]) == "RIFF" && string(audioBytes[8:12]) == "WAVE" {
		return "audio.wav"
	}
	return "audio.webm"
}

func (s *SttService) Transcribe(audioBytes []byte) (string, error) {
	cfg := s.getConfig()
	mode := cfg.GetSttMode()

	switch mode {
	case "local":
		return s.transcribeLocalWhisper(cfg, audioBytes)
	case "cloud":
		return s.transcribeCloud(cfg, audioBytes)
	default:
		return s.transcribeLegacyServer(cfg, audioBytes)
	}
}

func (s *SttService) transcribeLocalWhisper(cfg *internal.Config, audioBytes []byte) (string, error) {
	port := cfg.GetSttPort()
	endpoint := fmt.Sprintf("http://127.0.0.1:%d/inference", port)
	fileName := detectAudioFileName(audioBytes)

	fields := map[string]string{
		"response_format": "json",
	}
	if lang := strings.TrimSpace(cfg.SttLanguage); lang != "" && !strings.EqualFold(lang, "auto") {
		fields["language"] = lang
	}

	return s.postMultipartSTT(endpoint, "file", fileName, audioBytes, fields, nil, fmt.Sprintf("local Whisper server (port %d — make sure it is started in Settings -> AI & Server)", port))
}

func (s *SttService) transcribeCloud(cfg *internal.Config, audioBytes []byte) (string, error) {
	endpoint := strings.TrimSpace(cfg.SttCloudEndpoint)
	if endpoint == "" {
		return "", fmt.Errorf("cloud STT endpoint URL cannot be empty")
	}
	apiKey := strings.TrimSpace(cfg.SttCloudApiKey)
	provider := strings.ToLower(strings.TrimSpace(cfg.SttCloudProvider))
	fileName := detectAudioFileName(audioBytes)

	headers := make(map[string]string)
	fields := make(map[string]string)

	if provider == "elevenlabs" {
		if apiKey != "" {
			headers["xi-api-key"] = apiKey
		}
		modelID := strings.TrimSpace(cfg.SttCloudModel)
		if modelID == "" {
			modelID = "scribe_v1"
		}
		fields["model_id"] = modelID
		if lang := strings.TrimSpace(cfg.SttLanguage); lang != "" && !strings.EqualFold(lang, "auto") {
			fields["language_code"] = lang
		}
	} else {
		if apiKey != "" {
			headers["Authorization"] = "Bearer " + apiKey
		}
		modelName := strings.TrimSpace(cfg.SttCloudModel)
		if modelName == "" {
			modelName = "whisper-large-v3-turbo"
		}
		fields["model"] = modelName
		fields["response_format"] = "json"
		if lang := strings.TrimSpace(cfg.SttLanguage); lang != "" && !strings.EqualFold(lang, "auto") {
			fields["language"] = lang
		}
	}

	return s.postMultipartSTT(endpoint, "file", fileName, audioBytes, fields, headers, "cloud STT server")
}

func (s *SttService) transcribeLegacyServer(cfg *internal.Config, audioBytes []byte) (string, error) {
	endpoint := s.getServerEndpoint(cfg)
	fileName := detectAudioFileName(audioBytes)
	return s.postMultipartSTT(endpoint, "audio", fileName, audioBytes, nil, nil, "STT server")
}

func (s *SttService) postMultipartSTT(endpoint, fileField, fileName string, audioBytes []byte, fields, headers map[string]string, label string) (string, error) {
	var b bytes.Buffer
	w := multipart.NewWriter(&b)

	fw, err := w.CreateFormFile(fileField, fileName)
	if err != nil {
		return "", fmt.Errorf("failed to create form file: %w", err)
	}
	if _, err := fw.Write(audioBytes); err != nil {
		return "", fmt.Errorf("failed to write audio data: %w", err)
	}
	for k, v := range fields {
		if err := w.WriteField(k, v); err != nil {
			return "", fmt.Errorf("failed writing form field %s: %w", k, err)
		}
	}
	if err := w.Close(); err != nil {
		return "", fmt.Errorf("failed to close multipart writer: %w", err)
	}

	req, err := http.NewRequest(http.MethodPost, endpoint, &b)
	if err != nil {
		return "", fmt.Errorf("failed to create request: %w", err)
	}
	req.Header.Set("Content-Type", w.FormDataContentType())
	for k, v := range headers {
		req.Header.Set(k, v)
	}

	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: 30 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("request to %s (%s) failed: %w", label, endpoint, err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", fmt.Errorf("failed to read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("%s error (%d): %s", label, resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var res sttResponse
	if err := json.Unmarshal(body, &res); err != nil {
		return strings.TrimSpace(string(body)), nil
	}

	if res.Error != "" {
		return "", fmt.Errorf("%s", res.Error)
	}

	return strings.TrimSpace(res.Text), nil
}
