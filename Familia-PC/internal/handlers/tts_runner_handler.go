package handlers

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/services"
	"path/filepath"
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
	return internal.OpenDirectoryDialog("Select Piper TTS Folder")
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

func (h *TtsRunnerHandler) GetPiperEngineSetup() dto.EngineSetupInfo {
	return h.RunnerService.GetPiperEngineSetup()
}

func (h *TtsRunnerHandler) DownloadPiperEngine(optionID string) (dto.TtsRunnerConfig, error) {
	return h.RunnerService.DownloadPiperEngine(optionID)
}
