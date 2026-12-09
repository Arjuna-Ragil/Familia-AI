package handlers

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/services"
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
	return internal.OpenDirectoryDialog("Select llama.cpp Folder")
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

func (h *LlmRunnerHandler) GetLlamaEngineSetup() dto.EngineSetupInfo {
	return h.RunnerService.GetLlamaEngineSetup()
}
