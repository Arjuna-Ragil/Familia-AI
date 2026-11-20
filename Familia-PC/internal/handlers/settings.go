package handlers

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/sense"
	"Familia/internal/services"
	"fmt"
	"net/http"
	"strings"
	"time"
)

type SettingsHandler struct {
	modelService       *services.ModelService
	dynamicToolService *services.DynamicToolService
	stateTracker       *sense.StateTracker
	proactiveService   *services.ProactiveService
}

func NewSettingsHandler(modelService *services.ModelService) *SettingsHandler {
	return &SettingsHandler{
		modelService:       modelService,
		dynamicToolService: services.GetDynamicToolService(),
	}
}

func (h *SettingsHandler) SetStateTracker(tracker *sense.StateTracker) {
	h.stateTracker = tracker
}

func (h *SettingsHandler) SetProactiveService(proactiveService *services.ProactiveService) {
	h.proactiveService = proactiveService
}

func (h *SettingsHandler) GetCustomTools() ([]services.CustomToolMeta, error) {
	return h.dynamicToolService.GetCustomTools()
}

func (h *SettingsHandler) ToggleCustomTool(folderName string, enabled bool) ([]services.CustomToolMeta, error) {
	return h.dynamicToolService.ToggleCustomTool(folderName, enabled)
}

func (h *SettingsHandler) OpenScriptsFolder() error {
	return h.dynamicToolService.OpenScriptsFolder()
}

func (h *SettingsHandler) OpenWorkspaceFolder() error {
	dir, err := helpers.EnsureWorkspaceDir()
	if err != nil {
		return err
	}
	return helpers.OpenFolder(dir)
}

func (h *SettingsHandler) ResetFocusFolder() error {
	_, err := helpers.SelectFocusFolder("reset")
	return err
}

func (h *SettingsHandler) GetConfig() *internal.Config {
	return internal.GetConfig()
}

func (h *SettingsHandler) SaveConfig(cfg *internal.Config) error {
	if err := internal.SaveConfig(cfg); err != nil {
		return err
	}
	if h.stateTracker != nil && cfg != nil {
		h.stateTracker.SetSamplingEnabled(cfg.ProactiveEnabled)
	}
	if h.proactiveService != nil && cfg != nil {
		h.proactiveService.NotifyConfigChanged()
	}
	return nil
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
