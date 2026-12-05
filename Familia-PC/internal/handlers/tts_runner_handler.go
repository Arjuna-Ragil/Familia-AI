package handlers

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/services"
	"path/filepath"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type TtsRunnerHandler struct {
	RunnerService *services.TtsRunnerService
}

func NewTtsRunnerHandler(runnerService *services.TtsRunnerService) *TtsRunnerHandler {
	return &TtsRunnerHandler{
		RunnerService: runnerService,
	}
}

func (h *TtsRunnerHandler) SelectPiperFolder() (string, error) {
	if internal.AppCtx == nil {
		return "", nil
	}
	dir, err := wailsRuntime.OpenDirectoryDialog(internal.AppCtx, wailsRuntime.OpenDialogOptions{
		Title: "Select Piper TTS Folder",
	})
	if err != nil {
		return "", err
	}
	return dir, nil
}

func (h *TtsRunnerHandler) VerifyPiperPath(folderPath string) dto.PiperVerifyResult {
	valid, resolvedFolder, targetPath, err := h.RunnerService.VerifyPiperPath(folderPath)
	errMsg := ""
	if err != nil {
		errMsg = err.Error()
	}
	binName := ""
	if valid && targetPath != "" {
		binName = filepath.Base(targetPath)
	}
	return dto.PiperVerifyResult{
		Valid:        valid,
		ResolvedPath: resolvedFolder,
		TargetPath:   targetPath,
		BinaryName:   binName,
		Error:        errMsg,
	}
}

func (h *TtsRunnerHandler) GetTtsRunnerConfig(folderPath string) (dto.TtsRunnerConfig, error) {
	return h.RunnerService.GetTtsRunnerConfig(folderPath)
}

func (h *TtsRunnerHandler) SaveTtsRunnerConfig(cfg dto.TtsRunnerConfig) error {
	return h.RunnerService.SaveTtsRunnerConfig(cfg)
}

func (h *TtsRunnerHandler) DownloadPiperModel(folderPath, modelNameOrFile string) (dto.TtsRunnerConfig, error) {
	return h.RunnerService.DownloadPiperModel(folderPath, modelNameOrFile)
}

func (h *TtsRunnerHandler) DeletePiperModel(folderPath, modelFileName string) (dto.TtsRunnerConfig, error) {
	return h.RunnerService.DeletePiperModel(folderPath, modelFileName)
}

func (h *TtsRunnerHandler) GetTtsRunnerStatus() dto.TtsRunnerStatus {
	return h.RunnerService.GetTtsRunnerStatus()
}

func (h *TtsRunnerHandler) GetPiperEngineOptions() ([]dto.EngineInstallOption, error) {
	return h.RunnerService.GetPiperEngineOptions()
}

func (h *TtsRunnerHandler) DownloadPiperEngine(optionID string) (dto.TtsRunnerConfig, error) {
	return h.RunnerService.DownloadPiperEngine(optionID)
}
