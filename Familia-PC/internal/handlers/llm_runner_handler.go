package handlers

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/services"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type LlmRunnerHandler struct {
	RunnerService *services.LlmRunnerService
}

func NewLlmRunnerHandler(runnerService *services.LlmRunnerService) *LlmRunnerHandler {
	return &LlmRunnerHandler{
		RunnerService: runnerService,
	}
}

func (h *LlmRunnerHandler) SelectLlamaFolder() (string, error) {
	if internal.AppCtx == nil {
		return "", nil
	}
	dir, err := wailsRuntime.OpenDirectoryDialog(internal.AppCtx, wailsRuntime.OpenDialogOptions{
		Title: "Select llama.cpp Folder",
	})
	if err != nil {
		return "", err
	}
	return dir, nil
}

func (h *LlmRunnerHandler) VerifyLlamaPath(folderPath string) dto.LlamaVerifyResult {
	valid, resolvedFolder, targetPath, err := h.RunnerService.VerifyLlamaPath(folderPath)
	errMsg := ""
	if err != nil {
		errMsg = err.Error()
	}
	return dto.LlamaVerifyResult{
		Valid:        valid,
		ResolvedPath: resolvedFolder,
		TargetPath:   targetPath,
		Error:        errMsg,
	}
}

func (h *LlmRunnerHandler) GetLlamaConfig(folderPath string) (dto.LlamaRunnerConfig, error) {
	return h.RunnerService.GetLlamaConfig(folderPath)
}

func (h *LlmRunnerHandler) SaveLlamaConfig(cfg dto.LlamaRunnerConfig) error {
	return h.RunnerService.SaveLlamaConfig(cfg)
}

func (h *LlmRunnerHandler) StartLlamaServer(cfg dto.LlamaRunnerConfig) error {
	return h.RunnerService.StartLlamaServer(cfg)
}

func (h *LlmRunnerHandler) StopLlamaServer() error {
	return h.RunnerService.StopLlamaServer()
}

func (h *LlmRunnerHandler) GetLlamaStatus() dto.LlamaRunnerStatus {
	return h.RunnerService.GetLlamaStatus()
}

func (h *LlmRunnerHandler) GetLlamaEngineOptions() ([]dto.EngineInstallOption, error) {
	return h.RunnerService.GetLlamaEngineOptions()
}

func (h *LlmRunnerHandler) DownloadLlamaEngine(optionID string) (dto.LlamaRunnerConfig, error) {
	return h.RunnerService.DownloadLlamaEngine(optionID)
}
