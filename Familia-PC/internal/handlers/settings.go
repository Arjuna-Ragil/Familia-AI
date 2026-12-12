package handlers

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/helpers/memory"
	"Familia/internal/helpers/workspace"
	"Familia/internal/sense"
	"Familia/internal/services"
	"Familia/internal/services/skill"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type SettingsHandler struct {
	modelService       *services.ModelService
	dynamicToolService *services.DynamicToolService
	skillService       *skill.Service
	stateTracker       *sense.StateTracker
	proactiveService   *services.ProactiveService
	memoryService      *services.MemoryService
}

func NewSettingsHandler(modelService *services.ModelService) *SettingsHandler {
	return &SettingsHandler{
		modelService:       modelService,
		dynamicToolService: services.GetDynamicToolService(),
		skillService:       skill.GetService(),
	}
}

func (h *SettingsHandler) SetStateTracker(tracker *sense.StateTracker) {
	h.stateTracker = tracker
}

func (h *SettingsHandler) SetProactiveService(proactiveService *services.ProactiveService) {
	h.proactiveService = proactiveService
}

func (h *SettingsHandler) SetMemoryService(memoryService *services.MemoryService) {
	h.memoryService = memoryService
}

func (h *SettingsHandler) GetSkills() ([]skill.SkillMeta, error) {
	return h.skillService.GetSkills(), nil
}

func (h *SettingsHandler) ToggleSkill(origin string, folderName string, enabled bool) ([]skill.SkillMeta, error) {
	return h.skillService.ToggleSkill(origin, folderName, enabled)
}

func (h *SettingsHandler) OpenSkillsFolder() error {
	return h.skillService.OpenSkillsFolder()
}

func (h *SettingsHandler) OpenWorkspaceFolder() error {
	dir, err := workspace.EnsureDir()
	if err != nil {
		return err
	}
	return helpers.OpenFolder(dir)
}

func (h *SettingsHandler) OpenMemoryFolder() error {
	dir, err := memory.GetBaseDir()
	if err != nil {
		return err
	}
	if err := memory.EnsureLayout(dir); err != nil {
		return err
	}
	return helpers.OpenFolder(dir)
}

func (h *SettingsHandler) GetMemoryStatus() services.MemoryStatus {
	if h.memoryService == nil {
		return services.MemoryStatus{}
	}
	return h.memoryService.GetStatus()
}

func (h *SettingsHandler) DistillPendingMemoriesNow() (services.MemoryStatus, error) {
	if h.memoryService == nil {
		return services.MemoryStatus{}, fmt.Errorf("memory service is not initialized")
	}
	return h.memoryService.DistillPendingNow()
}

func (h *SettingsHandler) ResetFocusFolder() error {
	_, err := workspace.SelectFocusFolder("reset")
	return err
}

func (h *SettingsHandler) GetConfig() *internal.Config {
	return internal.GetConfig()
}

func preserveBackendOwnedFields(cfg, current *internal.Config) {
	if cfg == nil || current == nil {
		return
	}
	if strings.TrimSpace(cfg.LlamaPath) == "" && strings.TrimSpace(current.LlamaPath) != "" {
		cfg.LlamaPath = current.LlamaPath
	}
	if strings.TrimSpace(cfg.WhisperPath) == "" && strings.TrimSpace(current.WhisperPath) != "" {
		cfg.WhisperPath = current.WhisperPath
	}
	if strings.TrimSpace(cfg.PiperPath) == "" && strings.TrimSpace(current.PiperPath) != "" {
		cfg.PiperPath = current.PiperPath
	}
	if strings.TrimSpace(cfg.FocusFolder) == "" && strings.TrimSpace(current.FocusFolder) != "" {
		cfg.FocusFolder = current.FocusFolder
	}
	if strings.TrimSpace(cfg.AgentName) == "" && strings.TrimSpace(current.AgentName) != "" {
		cfg.AgentName = current.AgentName
	}
	if strings.TrimSpace(cfg.DeviceName) == "" && strings.TrimSpace(current.DeviceName) != "" {
		cfg.DeviceName = current.DeviceName
	}
	if cfg.P2PPort <= 0 && current.P2PPort > 0 {
		cfg.P2PPort = current.P2PPort
	}
	if cfg.DisabledInternalSkills == nil && current.DisabledInternalSkills != nil {
		cfg.DisabledInternalSkills = append([]string(nil), current.DisabledInternalSkills...)
	}
	if !cfg.OnboardingCompleted && current.OnboardingCompleted {
		cfg.OnboardingCompleted = true
	}
	if strings.TrimSpace(cfg.PointerMode) == "" && strings.TrimSpace(current.PointerMode) != "" {
		cfg.PointerMode = current.PointerMode
	}
	if strings.TrimSpace(cfg.PointerColor) == "" && strings.TrimSpace(current.PointerColor) != "" {
		cfg.PointerColor = current.PointerColor
	}
	if strings.TrimSpace(cfg.PointerCustomImage) == "" && strings.TrimSpace(current.PointerCustomImage) != "" {
		cfg.PointerCustomImage = current.PointerCustomImage
	}
}

func (h *SettingsHandler) notifyConfigUpdated(cfg *internal.Config) {
	if h.stateTracker != nil && cfg != nil {
		h.stateTracker.SetSamplingEnabled(cfg.ProactiveEnabled)
	}
	if h.proactiveService != nil && cfg != nil {
		h.proactiveService.NotifyConfigChanged()
	}
	if h.memoryService != nil && cfg != nil {
		h.memoryService.NotifyConfigChanged()
	}
	if cfg != nil {
		internal.EmitEvent("pointer_config_updated", buildPointerConfigState(cfg))
	}
}

func (h *SettingsHandler) SaveConfig(cfg *internal.Config) error {
	preserveBackendOwnedFields(cfg, internal.GetConfig())
	if err := internal.SaveConfig(cfg); err != nil {
		return err
	}
	h.notifyConfigUpdated(cfg)
	return nil
}

func (h *SettingsHandler) PatchConfig(patch map[string]any) (*internal.Config, error) {
	merged, err := internal.PatchConfig(patch)
	if err != nil {
		return nil, err
	}
	h.notifyConfigUpdated(merged)
	return merged, nil
}

func (h *SettingsHandler) GetCloudModels() ([]internal.CloudModelConfig, error) {
	return internal.LoadCloudModels(), nil
}

func (h *SettingsHandler) SaveCloudModels(models []internal.CloudModelConfig) error {
	cfg := internal.GetConfig()
	if cfg != nil {
		cfg.CloudModels = models
	}
	return internal.SaveCloudModels(models)
}

func (h *SettingsHandler) GetModels() ([]services.ModelInfo, error) {
	return h.modelService.GetModels()
}

func (h *SettingsHandler) ImportModel() ([]services.ModelInfo, error) {
	return h.modelService.ImportModel(internal.AppCtx)
}

func (h *SettingsHandler) DeleteModel(fileName string) error {
	return h.modelService.DeleteModel(fileName)
}

func (h *SettingsHandler) GetModelBase64(fileName string) (string, error) {
	return h.modelService.GetModelBase64(fileName)
}

func (h *SettingsHandler) GetImages() ([]services.ModelInfo, error) {
	return h.modelService.GetImages()
}

func (h *SettingsHandler) ImportImage() ([]services.ModelInfo, error) {
	return h.modelService.ImportImage(internal.AppCtx)
}

func (h *SettingsHandler) DeleteImage(fileName string) error {
	return h.modelService.DeleteImage(fileName)
}

func (h *SettingsHandler) GetImageBase64(fileName string) (string, error) {
	return h.modelService.GetImageBase64(fileName)
}

func (h *SettingsHandler) TestConnection(rawURL string) (bool, string) {
	cleanURL := strings.TrimSpace(rawURL)
	if cleanURL == "" {
		return false, "URL tidak boleh kosong"
	}

	if !strings.HasPrefix(cleanURL, "http://") && !strings.HasPrefix(cleanURL, "https://") {
		cleanURL = "http://" + cleanURL
	}

	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get(cleanURL)
	if err != nil {
		return false, fmt.Sprintf("Failed to connect: %v", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	return true, fmt.Sprintf("Connected successfully (Status: %d %s)", resp.StatusCode, resp.Status)
}

type ConnectionCheckResult struct {
	OK      bool   `json:"ok"`
	Message string `json:"message"`
}

func (h *SettingsHandler) VerifyLlmConnection(mode, endpointURL, apiKey, model string) ConnectionCheckResult {
	return verifyLlmConnectionWithClient(nil, mode, endpointURL, apiKey, model)
}

func verifyLlmConnectionWithClient(client *http.Client, mode, endpointURL, apiKey, model string) ConnectionCheckResult {
	normalizedMode := strings.ToLower(strings.TrimSpace(mode))
	if normalizedMode == "" {
		normalizedMode = "local"
	}

	cleanURL := strings.TrimSpace(endpointURL)
	if normalizedMode == "local" {
		if cleanURL == "" {
			cleanURL = "http://localhost:8080/v1/chat/completions"
		}
		if !strings.HasPrefix(cleanURL, "http://") && !strings.HasPrefix(cleanURL, "https://") {
			cleanURL = "http://" + cleanURL
		}

		base := cleanURL
		for _, suffix := range []string{"/v1/chat/completions", "/chat/completions", "/v1"} {
			if idx := strings.Index(strings.ToLower(base), suffix); idx > 0 {
				base = base[:idx]
				break
			}
		}
		base = strings.TrimRight(base, "/")

		if client == nil {
			client = &http.Client{Timeout: 5 * time.Second}
		}
		resp, err := client.Get(base + "/health")
		if err != nil {
			return ConnectionCheckResult{OK: false, Message: fmt.Sprintf("Local server not reachable at %s (start llama-server first): %v", base, err)}
		}
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
		_ = resp.Body.Close()

		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			return ConnectionCheckResult{OK: true, Message: "Local llama-server connected & ready"}
		}
		if resp.StatusCode == http.StatusServiceUnavailable {
			return ConnectionCheckResult{OK: false, Message: "Local llama-server is still loading the model (503). Wait a moment and verify again."}
		}

		modelsResp, mErr := client.Get(base + "/v1/models")
		if mErr == nil {
			_, _ = io.Copy(io.Discard, io.LimitReader(modelsResp.Body, 4096))
			_ = modelsResp.Body.Close()
			if modelsResp.StatusCode >= 200 && modelsResp.StatusCode < 300 {
				return ConnectionCheckResult{OK: true, Message: "Local OpenAI-compatible server connected"}
			}
		}
		return ConnectionCheckResult{OK: false, Message: fmt.Sprintf("Local LLM server returned status %d", resp.StatusCode)}
	}

	if cleanURL == "" {
		return ConnectionCheckResult{OK: false, Message: "Endpoint URL cannot be empty"}
	}
	if !strings.HasPrefix(cleanURL, "http://") && !strings.HasPrefix(cleanURL, "https://") {
		cleanURL = "https://" + cleanURL
	}
	if strings.TrimSpace(model) == "" {
		return ConnectionCheckResult{OK: false, Message: "Model name cannot be empty"}
	}
	if strings.TrimSpace(apiKey) == "" && !strings.Contains(cleanURL, "localhost") && !strings.Contains(cleanURL, "127.0.0.1") {
		return ConnectionCheckResult{OK: false, Message: "API key cannot be empty for Cloud providers"}
	}

	payloadBytes, err := json.Marshal(map[string]any{
		"model":      strings.TrimSpace(model),
		"messages":   []map[string]string{{"role": "user", "content": "hi"}},
		"max_tokens": 1,
	})
	if err != nil {
		return ConnectionCheckResult{OK: false, Message: fmt.Sprintf("Failed building verification payload: %v", err)}
	}

	req, err := http.NewRequest(http.MethodPost, cleanURL, bytes.NewReader(payloadBytes))
	if err != nil {
		return ConnectionCheckResult{OK: false, Message: fmt.Sprintf("Invalid Endpoint URL: %v", err)}
	}
	req.Header.Set("Content-Type", "application/json")
	if strings.TrimSpace(apiKey) != "" {
		req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(apiKey))
	}

	if client == nil {
		client = &http.Client{Timeout: 12 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		return ConnectionCheckResult{OK: false, Message: fmt.Sprintf("Failed connecting to Cloud API: %v", err)}
	}
	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
	_ = resp.Body.Close()

	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		return ConnectionCheckResult{OK: true, Message: "Cloud API connected & verified"}
	}
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		return ConnectionCheckResult{OK: false, Message: fmt.Sprintf("Authentication failed (%d): check your API key", resp.StatusCode)}
	}
	if resp.StatusCode == http.StatusNotFound {
		return ConnectionCheckResult{OK: false, Message: "Endpoint or model not found (404): verify Endpoint URL and Model name"}
	}
	snippet := strings.TrimSpace(string(bodyBytes))
	if len(snippet) > 160 {
		snippet = snippet[:160] + "..."
	}
	if snippet != "" {
		return ConnectionCheckResult{OK: false, Message: fmt.Sprintf("Cloud API error (%d): %s", resp.StatusCode, snippet)}
	}
	return ConnectionCheckResult{OK: false, Message: fmt.Sprintf("Cloud API returned status %d", resp.StatusCode)}
}

type PointerConfigState struct {
	Mode           string `json:"pointerMode"`
	Color          string `json:"pointerColor"`
	CustomImageURL string `json:"pointerCustomImageUrl"`
}

func pointerImageMime(ext string) (string, bool) {
	switch strings.ToLower(ext) {
	case ".png":
		return "image/png", true
	case ".webp":
		return "image/webp", true
	case ".gif":
		return "image/gif", true
	case ".svg":
		return "image/svg+xml", true
	case ".jpg", ".jpeg":
		return "image/jpeg", true
	default:
		return "", false
	}
}

func buildPointerConfigState(cfg *internal.Config) PointerConfigState {
	mode := "default"
	color := "#ec4899"
	customURL := ""

	if cfg != nil {
		if strings.EqualFold(strings.TrimSpace(cfg.PointerMode), "custom") {
			mode = "custom"
		}
		if c := strings.TrimSpace(cfg.PointerColor); c != "" {
			color = c
		}
		if imgName := strings.TrimSpace(cfg.PointerCustomImage); imgName != "" {
			cleanName := filepath.Base(imgName)
			if mime, ok := pointerImageMime(filepath.Ext(cleanName)); ok {
				if data, err := os.ReadFile(internal.ResolveAppDataFile(cleanName)); err == nil && len(data) > 0 {
					customURL = fmt.Sprintf("data:%s;base64,%s", mime, base64.StdEncoding.EncodeToString(data))
				}
			}
		}
	}

	return PointerConfigState{
		Mode:           mode,
		Color:          color,
		CustomImageURL: customURL,
	}
}

func (h *SettingsHandler) GetPointerConfig() PointerConfigState {
	return buildPointerConfigState(internal.GetConfig())
}

func (h *SettingsHandler) ImportPointerImage() (PointerConfigState, error) {
	selectedPath, err := internal.OpenFileDialog(
		"Select Custom Cursor Image",
		"Cursor Images (*.png;*.webp;*.gif;*.svg;*.jpg)",
		"*.png;*.webp;*.gif;*.svg;*.jpg;*.jpeg",
	)
	if err != nil {
		return h.GetPointerConfig(), fmt.Errorf("error opening file dialog: %w", err)
	}
	if strings.TrimSpace(selectedPath) == "" {
		return h.GetPointerConfig(), nil
	}

	ext := strings.ToLower(filepath.Ext(selectedPath))
	if _, ok := pointerImageMime(ext); !ok {
		return h.GetPointerConfig(), fmt.Errorf("unsupported cursor image format %q (use PNG, WebP, GIF, SVG, or JPG)", ext)
	}

	const maxCursorImageBytes = 2 * 1024 * 1024
	data, err := os.ReadFile(selectedPath)
	if err != nil {
		return h.GetPointerConfig(), fmt.Errorf("failed reading image file: %w", err)
	}
	if len(data) == 0 || len(data) > maxCursorImageBytes {
		return h.GetPointerConfig(), fmt.Errorf("cursor image must be non-empty and under 2 MB")
	}

	for _, oldExt := range []string{".png", ".webp", ".gif", ".svg", ".jpg", ".jpeg"} {
		oldPath := internal.ResolveAppDataFile("pointer_custom" + oldExt)
		if oldExt != ext {
			_ = os.Remove(oldPath)
		}
	}

	fileName := "pointer_custom" + ext
	destPath := internal.ResolveAppDataFile(fileName)
	if err := os.WriteFile(destPath, data, 0644); err != nil {
		return h.GetPointerConfig(), fmt.Errorf("failed saving custom cursor image: %w", err)
	}

	merged, err := internal.PatchConfig(map[string]any{
		"pointerMode":        "custom",
		"pointerCustomImage": fileName,
	})
	if err != nil {
		return h.GetPointerConfig(), err
	}
	h.notifyConfigUpdated(merged)
	return buildPointerConfigState(merged), nil
}
