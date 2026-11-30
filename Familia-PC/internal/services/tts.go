package services

import (
	"Familia/internal"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"time"
)

type TtsService struct {
	cfg             *internal.Config
	followGlobalCfg bool
	httpClient      *http.Client
	runner          *TtsRunnerService
	activeMu        sync.Mutex
	activeSeq       uint64
	activeCancel    context.CancelFunc
}

func NewTtsService(cfg *internal.Config) (*TtsService, error) {
	followGlobal := cfg == nil || cfg == internal.AppConfig
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &TtsService{
		cfg:             cfg,
		followGlobalCfg: followGlobal,
		runner:          NewTtsRunnerService(cfg),
	}, nil
}

func (s *TtsService) getConfig() *internal.Config {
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

func (s *TtsService) getRunner(cfg *internal.Config) *TtsRunnerService {
	if s.runner != nil {
		return s.runner
	}
	return NewTtsRunnerService(cfg)
}

func (s *TtsService) beginActiveTTS() (context.Context, uint64) {
	ctx, cancel := context.WithCancel(context.Background())

	s.activeMu.Lock()
	prevCancel := s.activeCancel
	s.activeSeq++
	seq := s.activeSeq
	s.activeCancel = cancel
	s.activeMu.Unlock()

	if prevCancel != nil {
		prevCancel()
	}
	return ctx, seq
}

func (s *TtsService) finishActiveTTS(seq uint64) {
	s.activeMu.Lock()
	cancel := s.activeCancel
	if s.activeSeq == seq {
		s.activeCancel = nil
	} else {
		cancel = nil
	}
	s.activeMu.Unlock()

	if cancel != nil {
		cancel()
	}
}

// CancelCurrent aborts any in-flight Piper subprocess or cloud TTS HTTP request.
func (s *TtsService) CancelCurrent() {
	s.activeMu.Lock()
	cancel := s.activeCancel
	s.activeCancel = nil
	s.activeSeq++
	s.activeMu.Unlock()

	if cancel != nil {
		cancel()
	}
}

func (s *TtsService) Generate(text string, sid int) ([]byte, error) {
	if strings.TrimSpace(text) == "" {
		return nil, fmt.Errorf("text cannot be empty")
	}

	ctx, seq := s.beginActiveTTS()
	defer s.finishActiveTTS(seq)

	cfg := s.getConfig()
	if sid < 0 && cfg != nil {
		sid = cfg.TtsSid
	}

	if cfg.GetTtsMode() == "cloud" {
		return s.generateCloud(ctx, cfg, text)
	}
	return s.generateLocalPiper(ctx, cfg, text, sid)
}

func (s *TtsService) generateLocalPiper(parentCtx context.Context, cfg *internal.Config, text string, sid int) ([]byte, error) {
	runner := s.getRunner(cfg)
	piperPath := ""
	modelRef := ""
	if cfg != nil {
		piperPath = cfg.PiperPath
		modelRef = strings.TrimSpace(cfg.TtsModel)
	}
	if modelRef == "" {
		modelRef = "en_GB-cori-medium.onnx"
	}

	valid, resolvedDir, binaryPath, err := runner.VerifyPiperPath(piperPath)
	if !valid {
		return nil, fmt.Errorf("local Piper executable not configured (set Piper folder in Settings -> System): %w", err)
	}

	modelPath, ok := findPiperModelPath(resolvedDir, modelRef)
	if !ok {
		return nil, fmt.Errorf("piper voice model %q not found in %s (download or select one in Settings -> System)", modelRef, resolvedDir)
	}

	numSpeakers, _ := ParsePiperModelSpeakers(modelPath)
	if numSpeakers > 1 && (sid < 0 || sid >= numSpeakers) {
		return nil, fmt.Errorf("speaker ID %d is out of range for %s (valid: 0-%d)", sid, modelRef, numSpeakers-1)
	}

	tmpFile, err := os.CreateTemp("", "familia-piper-*.wav")
	if err != nil {
		return nil, fmt.Errorf("failed creating temp wav file: %w", err)
	}
	tmpWavPath := tmpFile.Name()
	_ = tmpFile.Close()
	defer func() {
		_ = os.Remove(tmpWavPath)
	}()

	args := []string{"-m", modelPath}
	if numSpeakers > 1 {
		args = append(args, "--speaker", strconv.Itoa(sid))
	}
	args = append(args, "-f", tmpWavPath)

	if parentCtx == nil {
		parentCtx = context.Background()
	}
	ctx, cancel := context.WithTimeout(parentCtx, 45*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, binaryPath, args...)
	cmd.Dir = resolvedDir
	configureProcessAttributes(cmd)
	cmd.Stdin = strings.NewReader(text + "\n")
	var stderrBuf bytes.Buffer
	cmd.Stderr = &stderrBuf

	if err := cmd.Run(); err != nil {
		detail := strings.TrimSpace(stderrBuf.String())
		if detail != "" {
			return nil, fmt.Errorf("piper synthesis failed: %w (%s)", err, detail)
		}
		return nil, fmt.Errorf("piper synthesis failed: %w", err)
	}

	wavBytes, err := os.ReadFile(tmpWavPath)
	if err != nil {
		return nil, fmt.Errorf("failed reading piper audio output: %w", err)
	}
	if len(wavBytes) == 0 {
		return nil, fmt.Errorf("piper produced empty audio output")
	}
	return wavBytes, nil
}

func (s *TtsService) generateCloud(ctx context.Context, cfg *internal.Config, text string) ([]byte, error) {
	if cfg == nil {
		return nil, fmt.Errorf("cloud TTS config not initialized")
	}
	endpoint := strings.TrimSpace(cfg.TtsCloudEndpoint)
	if endpoint == "" {
		return nil, fmt.Errorf("cloud TTS endpoint URL cannot be empty")
	}

	apiKey := strings.TrimSpace(cfg.TtsCloudApiKey)
	provider := strings.ToLower(strings.TrimSpace(cfg.TtsCloudProvider))
	model := strings.TrimSpace(cfg.TtsCloudModel)
	voice := strings.TrimSpace(cfg.TtsCloudVoice)

	headers := make(map[string]string)
	var payload any

	if provider == "elevenlabs" {
		if voice == "" {
			voice = "21m00Tcm4TlvDq8ikWAM"
		}
		if strings.Contains(endpoint, "{voice_id}") {
			endpoint = strings.ReplaceAll(endpoint, "{voice_id}", voice)
		} else {
			trimmedEp := strings.TrimRight(endpoint, "/")
			if !strings.HasSuffix(trimmedEp, "/"+voice) {
				endpoint = trimmedEp + "/" + voice
			} else {
				endpoint = trimmedEp
			}
		}
		if model == "" {
			model = "eleven_flash_v2_5"
		}
		if apiKey != "" {
			headers["xi-api-key"] = apiKey
		}
		headers["Accept"] = "audio/mpeg"
		payload = map[string]any{
			"text":     text,
			"model_id": model,
		}
	} else {
		if model == "" {
			model = "tts-1"
		}
		if voice == "" {
			voice = "nova"
		}
		if apiKey != "" {
			headers["Authorization"] = "Bearer " + apiKey
		}
		payload = map[string]any{
			"model":           model,
			"input":           text,
			"voice":           voice,
			"response_format": "mp3",
		}
	}

	return s.postJsonAudio(ctx, endpoint, payload, headers, "cloud TTS server")
}

func (s *TtsService) postJsonAudio(parentCtx context.Context, endpoint string, payload any, headers map[string]string, label string) ([]byte, error) {
	if parentCtx == nil {
		parentCtx = context.Background()
	}
	ctx, cancel := context.WithTimeout(parentCtx, 45*time.Second)
	defer cancel()

	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("failed to encode request: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewBuffer(body))
	if err != nil {
		return nil, fmt.Errorf("failed creating request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}

	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: 45 * time.Second}
	}

	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed reaching %s: %w", label, err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode != http.StatusOK {
		respBody, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("%s returned status %d: %s", label, resp.StatusCode, strings.TrimSpace(string(respBody)))
	}

	audioBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read audio bytes: %w", err)
	}
	return audioBytes, nil
}
