package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"bufio"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type LlmRunnerService struct {
	mu              sync.Mutex
	cfg             *internal.Config
	cmd             *exec.Cmd
	status          dto.LlamaRunnerStatus
	recentLogs      []string
	logMu           sync.RWMutex
	llamaConfig     dto.LlamaRunnerConfig
	downloading     bool
	onServerStarted func()
}

func (s *LlmRunnerService) SetOnServerStarted(fn func()) {
	s.mu.Lock()
	s.onServerStarted = fn
	s.mu.Unlock()
}

func NewLlmRunnerService(cfg *internal.Config) *LlmRunnerService {
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &LlmRunnerService{
		cfg:        cfg,
		recentLogs: make([]string, 0, 50),
		status: dto.LlamaRunnerStatus{
			IsRunning: false,
			Port:      8080,
		},
	}
}

func (s *LlmRunnerService) getConfig() *internal.Config {
	if cfg := internal.GetConfig(); cfg != nil {
		return cfg
	}
	return s.cfg
}

func (s *LlmRunnerService) GetBinaryName() string {
	if runtime.GOOS == "windows" {
		return "llama-server.exe"
	}
	return "llama-server"
}

func (s *LlmRunnerService) VerifyLlamaPath(folderPath string) (bool, string, string, error) {
	trimmed := strings.Trim(strings.TrimSpace(folderPath), "\"'")
	if trimmed == "" {
		return false, "", "", fmt.Errorf("folder path cannot be empty")
	}

	cleaned := filepath.Clean(trimmed)
	binaryName := s.GetBinaryName()

	if strings.EqualFold(filepath.Base(cleaned), binaryName) || strings.EqualFold(filepath.Base(cleaned), "llama-server") {
		cleaned = filepath.Dir(cleaned)
	}
	targetPath := filepath.Join(cleaned, binaryName)
	if info, err := os.Stat(targetPath); err == nil && !info.IsDir() {
		return true, cleaned, targetPath, nil
	}

	if entries, err := os.ReadDir(cleaned); err == nil {
		for _, entry := range entries {
			if entry.IsDir() {
				subDir := filepath.Join(cleaned, entry.Name())
				subTarget := filepath.Join(subDir, binaryName)
				if sInfo, sErr := os.Stat(subTarget); sErr == nil && !sInfo.IsDir() {
					return true, subDir, subTarget, nil
				}
				if strings.EqualFold(entry.Name(), "build") {
					binTarget := filepath.Join(subDir, "bin", binaryName)
					if bInfo, bErr := os.Stat(binTarget); bErr == nil && !bInfo.IsDir() {
						return true, filepath.Join(subDir, "bin"), binTarget, nil
					}
				}
			}
		}
	}

	return false, cleaned, targetPath, fmt.Errorf("binary '%s' not found in %s", binaryName, cleaned)
}

func (s *LlmRunnerService) GetLlamaConfig(folderPath string) (dto.LlamaRunnerConfig, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	activeCfg := s.getConfig()
	trimmed := strings.Trim(strings.TrimSpace(folderPath), "\"'")
	if trimmed == "" && activeCfg != nil && strings.TrimSpace(activeCfg.LlamaPath) != "" {
		trimmed = strings.Trim(strings.TrimSpace(activeCfg.LlamaPath), "\"'")
	}

	valid, resolvedPath, _, err := s.VerifyLlamaPath(trimmed)
	if !valid {
		return dto.LlamaRunnerConfig{}, err
	}
	folderPath = resolvedPath

	iniPath := filepath.Join(folderPath, "model.ini")
	if _, err := os.Stat(iniPath); err == nil {
		cfg, err := helpers.ParseModelIni(iniPath)
		if err == nil {
			cfg.LlamaPath = folderPath
			if cfg.GpuLayers <= 0 {
				cfg.GpuLayers = 99
			}
			if cfg.SleepIdleSeconds <= 0 {
				cfg.SleepIdleSeconds = 900
			}
			if cfg.Port <= 0 {
				cfg.Port = 8080
			}
			s.llamaConfig = cfg
			return cfg, nil
		}
		log.Printf("[LlmRunner] Warning parsing existing model.ini: %v, regenerating defaults", err)
	}

	defaultModelAlias := "gemma-4-E4B"
	defaultModelRepo := "unsloth/gemma-4-E4B-it-GGUF"
	if activeCfg != nil && strings.TrimSpace(activeCfg.LlmModel) != "" {
		defaultModelAlias = strings.TrimSpace(activeCfg.LlmModel)
	}

	cfg := dto.LlamaRunnerConfig{
		LlamaPath:        folderPath,
		ContextSize:      8192,
		Parallel:         1,
		GpuLayers:        99,
		SleepIdleSeconds: 900,
		Port:             8080,
		ActiveModel:      defaultModelAlias,
		Models: []dto.LlamaModelPreset{
			{
				Alias: defaultModelAlias,
				HF:    defaultModelRepo,
			},
		},
	}

	_ = helpers.SerializeModelIni(iniPath, cfg)
	s.llamaConfig = cfg
	return cfg, nil
}

func (s *LlmRunnerService) SaveLlamaConfig(cfg dto.LlamaRunnerConfig) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	valid, resolvedPath, _, err := s.VerifyLlamaPath(cfg.LlamaPath)
	if !valid {
		return err
	}
	cfg.LlamaPath = resolvedPath

	iniPath := filepath.Join(cfg.LlamaPath, "model.ini")
	if err := helpers.SerializeModelIni(iniPath, cfg); err != nil {
		return fmt.Errorf("failed saving model.ini: %w", err)
	}

	s.llamaConfig = cfg

	currentCfg := s.getConfig()
	if currentCfg != nil {
		if strings.TrimSpace(cfg.LlamaPath) != "" {
			currentCfg.LlamaPath = strings.TrimSpace(cfg.LlamaPath)
		}
		if strings.TrimSpace(cfg.ActiveModel) != "" {
			currentCfg.LlmModel = strings.TrimSpace(cfg.ActiveModel)
		}
		_ = internal.SaveConfig(currentCfg)
	}

	return nil
}

func (s *LlmRunnerService) StartLlamaServer(cfg dto.LlamaRunnerConfig) error {
	s.mu.Lock()
	if s.status.IsRunning && s.cmd != nil && s.cmd.Process != nil {
		s.mu.Unlock()
		return fmt.Errorf("llama-server is already running (PID: %d)", s.cmd.Process.Pid)
	}
	s.mu.Unlock()

	valid, resolvedPath, binaryPath, err := s.VerifyLlamaPath(cfg.LlamaPath)
	if !valid {
		return err
	}
	cfg.LlamaPath = resolvedPath

	if err := s.SaveLlamaConfig(cfg); err != nil {
		return err
	}

	port := cfg.Port
	if port <= 0 {
		port = 8080
	}
	gpuLayers := cfg.GpuLayers
	if gpuLayers <= 0 {
		gpuLayers = 99
	}
	sleepSeconds := cfg.SleepIdleSeconds
	if sleepSeconds <= 0 {
		sleepSeconds = 900
	}

	args := []string{
		"--models-preset", "model.ini",
		"--models-max", "1",
		"--sleep-idle-seconds", strconv.Itoa(sleepSeconds),
		"-ngl", strconv.Itoa(gpuLayers),
		"--port", strconv.Itoa(port),
	}

	cmd := exec.Command(binaryPath, args...)
	cmd.Dir = cfg.LlamaPath
	configureProcessAttributes(cmd)

	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		return fmt.Errorf("failed creating stdout pipe: %w", err)
	}
	stderrPipe, err := cmd.StderrPipe()
	if err != nil {
		return fmt.Errorf("failed creating stderr pipe: %w", err)
	}

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed starting llama-server: %w", err)
	}

	s.mu.Lock()
	s.cmd = cmd
	s.status = dto.LlamaRunnerStatus{
		IsRunning:   true,
		PID:         cmd.Process.Pid,
		Port:        port,
		ActiveModel: cfg.ActiveModel,
		Error:       "",
	}
	s.recentLogs = make([]string, 0, 50)
	s.mu.Unlock()

	s.appendLog(fmt.Sprintf("[System] Started llama-server (PID: %d, Port: %d)", cmd.Process.Pid, port))
	s.emitStatus()

	s.mu.Lock()
	onStarted := s.onServerStarted
	s.mu.Unlock()
	if onStarted != nil {
		onStarted()
	}

	go s.streamLogs(stdoutPipe)
	go s.streamLogs(stderrPipe)

	go func() {
		err := cmd.Wait()
		s.mu.Lock()
		s.status.IsRunning = false
		s.status.PID = 0
		if err != nil {
			s.status.Error = err.Error()
		}
		s.cmd = nil
		s.mu.Unlock()

		s.appendLog(fmt.Sprintf("[System] llama-server stopped%s", formatWaitErr(err)))
		s.emitStatus()
	}()

	return nil
}

func (s *LlmRunnerService) StopLlamaServer() error {
	s.mu.Lock()
	if s.cmd == nil || s.cmd.Process == nil {
		s.status.IsRunning = false
		s.status.PID = 0
		s.mu.Unlock()
		s.emitStatus()
		return nil
	}

	cmd := s.cmd
	pid := 0
	if cmd.Process != nil {
		pid = cmd.Process.Pid
	}
	s.status.IsRunning = false
	s.status.PID = 0
	s.cmd = nil
	s.mu.Unlock()

	err := killProcessTree(cmd, pid)

	s.appendLog(fmt.Sprintf("[System] Stopped llama-server (PID: %d)", pid))
	s.emitStatus()
	return err
}

func (s *LlmRunnerService) Shutdown() {
	_ = s.StopLlamaServer()
}

func (s *LlmRunnerService) appendLog(line string) {
	s.logMu.Lock()
	defer s.logMu.Unlock()

	if len(s.recentLogs) >= 50 {
		s.recentLogs = s.recentLogs[1:]
	}
	s.recentLogs = append(s.recentLogs, line)
}

func (s *LlmRunnerService) streamLogs(r io.Reader) {
	scanner := bufio.NewScanner(r)
	for scanner.Scan() {
		text := scanner.Text()
		s.appendLog(text)
		log.Printf("[llama-server] %s", text)
	}
	if err := scanner.Err(); err != nil {
		log.Printf("Failed reading data: %v", err)
	}
}

func (s *LlmRunnerService) GetLlamaStatus() dto.LlamaRunnerStatus {
	s.mu.Lock()
	st := s.status
	s.mu.Unlock()

	s.logMu.RLock()
	st.RecentLogs = make([]string, len(s.recentLogs))
	copy(st.RecentLogs, s.recentLogs)
	s.logMu.RUnlock()

	return st
}

func (s *LlmRunnerService) emitStatus() {
	if internal.AppCtx != nil {
		st := s.GetLlamaStatus()
		wailsRuntime.EventsEmit(internal.AppCtx, "llama_status_change", st)
	}
}

func formatWaitErr(err error) string {
	if err == nil {
		return ""
	}
	return " (exit: " + err.Error() + ")"
}

// GetLlamaEngineOptions returns available llama.cpp binary packages for the current OS/arch.
func (s *LlmRunnerService) GetLlamaEngineOptions() ([]dto.EngineInstallOption, error) {
	release, err := fetchGitHubLatestRelease(nil, llamaReleasesAPIURL)
	if err != nil {
		return nil, fmt.Errorf("failed fetching llama.cpp releases: %w", err)
	}
	options := matchLlamaOptions(release, runtime.GOOS, runtime.GOARCH)
	if len(options) == 0 {
		return nil, fmt.Errorf("no prebuilt llama.cpp binaries found for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	return options, nil
}

// DownloadLlamaEngine downloads, extracts, and activates the chosen llama.cpp engine package.
func (s *LlmRunnerService) DownloadLlamaEngine(optionID string) (dto.LlamaRunnerConfig, error) {
	s.mu.Lock()
	if s.downloading {
		s.mu.Unlock()
		return dto.LlamaRunnerConfig{}, fmt.Errorf("an engine download is already in progress")
	}
	if s.status.IsRunning {
		s.mu.Unlock()
		return dto.LlamaRunnerConfig{}, fmt.Errorf("stop llama-server before downloading or replacing the engine")
	}
	s.downloading = true
	s.mu.Unlock()

	defer func() {
		s.mu.Lock()
		s.downloading = false
		s.mu.Unlock()
	}()

	options, err := s.GetLlamaEngineOptions()
	if err != nil {
		return dto.LlamaRunnerConfig{}, err
	}
	selected, ok := findEngineOptionByID(options, optionID)
	if !ok {
		return dto.LlamaRunnerConfig{}, fmt.Errorf("unknown llama.cpp engine option %q", optionID)
	}

	destDir := internal.ResolveEngineDir("llama")
	if err := installEngineOption(nil, "llama", selected, destDir); err != nil {
		return dto.LlamaRunnerConfig{}, err
	}

	valid, resolvedPath, _, verifyErr := s.VerifyLlamaPath(destDir)
	if !valid {
		return dto.LlamaRunnerConfig{}, fmt.Errorf("downloaded llama.cpp package could not be verified: %w", verifyErr)
	}

	if currentCfg := s.getConfig(); currentCfg != nil {
		currentCfg.LlamaPath = resolvedPath
		_ = internal.SaveConfig(currentCfg)
	}
	return s.GetLlamaConfig(resolvedPath)
}
