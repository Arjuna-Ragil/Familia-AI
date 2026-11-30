package handlers

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/helpers/memory"
	"Familia/internal/helpers/workspace"
	"Familia/internal/sense"
	"Familia/internal/services"
	"Familia/internal/services/skill"
	"fmt"
	"net/http"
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
}

func (h *SettingsHandler) SaveConfig(cfg *internal.Config) error {
	preserveBackendOwnedFields(cfg, internal.GetConfig())
	if err := internal.SaveConfig(cfg); err != nil {
		return err
	}
	h.notifyConfigUpdated(cfg)
	return nil
}

// PatchConfig merges only provided fields onto live backend config so stale UI state cannot wipe runner paths.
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
