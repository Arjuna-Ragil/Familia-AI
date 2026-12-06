package handlers

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/services"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type SttRunnerHandler struct {
	RunnerService *services.SttRunnerService
}

func NewSttRunnerHandler(runnerService *services.SttRunnerService) *SttRunnerHandler {
	return &SttRunnerHandler{
		RunnerService: runnerService,
	}
}

func (h *SttRunnerHandler) SelectWhisperFolder() (string, error) {
	if internal.AppCtx == nil {
		return "", nil
	}
	dir, err := wailsRuntime.OpenDirectoryDialog(internal.AppCtx, wailsRuntime.OpenDialogOptions{
		Title: "Select whisper.cpp Folder",
	})
	if err != nil {
		return "", err
	}
	return dir, nil
}

func (h *SttRunnerHandler) VerifyWhisperPath(folderPath string) dto.WhisperVerifyResult {
	valid, resolvedFolder, targetPath, err := h.RunnerService.VerifyWhisperPath(folderPath)
	errMsg := ""
	if err != nil {
		errMsg = err.Error()
	}
	return dto.WhisperVerifyResult{
		Valid:        valid,
		ResolvedPath: resolvedFolder,
		TargetPath:   targetPath,
		Error:        errMsg,
	}
}

func (h *SttRunnerHandler) GetSttRunnerConfig(folderPath string) (dto.SttRunnerConfig, error) {
	return h.RunnerService.GetSttRunnerConfig(folderPath)
}

func (h *SttRunnerHandler) SaveSttRunnerConfig(cfg dto.SttRunnerConfig) error {
	return h.RunnerService.SaveSttRunnerConfig(cfg)
}

func (h *SttRunnerHandler) DownloadWhisperModel(folderPath, modelNameOrFile string) (dto.SttRunnerConfig, error) {
	return h.RunnerService.DownloadWhisperModel(folderPath, modelNameOrFile)
}

func (h *SttRunnerHandler) DeleteWhisperModel(folderPath, modelFileName string) (dto.SttRunnerConfig, error) {
	return h.RunnerService.DeleteWhisperModel(folderPath, modelFileName)
}

func (h *SttRunnerHandler) GetWhisperEngineOptions() ([]dto.EngineInstallOption, error) {
	return h.RunnerService.GetWhisperEngineOptions()
}

func (h *SttRunnerHandler) DownloadWhisperEngine(optionID string) (dto.SttRunnerConfig, error) {
	return h.RunnerService.DownloadWhisperEngine(optionID)
}

func (h *SttRunnerHandler) StartWhisperServer(cfg dto.SttRunnerConfig) error {
	return h.RunnerService.StartWhisperServer(cfg)
}

func (h *SttRunnerHandler) StopWhisperServer() error {
	return h.RunnerService.StopWhisperServer()
}

func (h *SttRunnerHandler) GetSttRunnerStatus() dto.SttRunnerStatus {
	return h.RunnerService.GetSttRunnerStatus()
}
