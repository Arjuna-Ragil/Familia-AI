package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"bufio"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

var defaultWhisperPresets = []dto.WhisperModelPreset{
	{
		Name:        "tiny (~75 MB, fastest EN)",
		FileName:    "ggml-tiny.bin",
		DownloadURL: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin",
		SizeLabel:   "~75 MB",
	},
	{
		Name:        "base (~148 MB, balanced EN)",
		FileName:    "ggml-base.bin",
		DownloadURL: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin",
		SizeLabel:   "~148 MB",
	},
	{
		Name:        "small (~466 MB, good EN)",
		FileName:    "ggml-small.bin",
		DownloadURL: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin",
		SizeLabel:   "~466 MB",
	},
	{
		Name:        "large-v3-turbo-q5_0 (~574 MB, best EN)",
		FileName:    "ggml-large-v3-turbo-q5_0.bin",
		DownloadURL: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin",
		SizeLabel:   "~574 MB",
	},
}

type SttRunnerService struct {
	mu              sync.Mutex
	cfg             *internal.Config
	followGlobalCfg bool
	httpClient      *http.Client
	cmd             *exec.Cmd
	status          dto.SttRunnerStatus
	recentLogs      []string
	logMu           sync.RWMutex
	runnerConfig    dto.SttRunnerConfig
	downloading     bool
}

func NewSttRunnerService(cfg *internal.Config) *SttRunnerService {
	followGlobal := cfg == nil || cfg == internal.AppConfig
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	port := internal.DefaultSttPort
	if cfg != nil {
		port = cfg.GetSttPort()
	}
	return &SttRunnerService{
		cfg:             cfg,
		followGlobalCfg: followGlobal,
		recentLogs:      make([]string, 0, 50),
		status: dto.SttRunnerStatus{
			IsRunning: false,
			Port:      port,
		},
	}
}

func (s *SttRunnerService) getConfig() *internal.Config {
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

func (s *SttRunnerService) GetBinaryName() string {
	if runtime.GOOS == "windows" {
		return "whisper-server.exe"
	}
	return "whisper-server"
}

// VerifyWhisperPath searches folderPath (and direct subfolders / build/bin) for whisper-server.
func (s *SttRunnerService) VerifyWhisperPath(folderPath string) (bool, string, string, error) {
	trimmed := strings.Trim(strings.TrimSpace(folderPath), "\"'")
	if trimmed == "" {
		return false, "", "", fmt.Errorf("folder path cannot be empty")
	}

	cleaned := filepath.Clean(trimmed)
	binaryName := s.GetBinaryName()

	if strings.EqualFold(filepath.Base(cleaned), binaryName) || strings.EqualFold(filepath.Base(cleaned), "whisper-server") {
		cleaned = filepath.Dir(cleaned)
	}
	targetPath := filepath.Join(cleaned, binaryName)
	if info, err := os.Stat(targetPath); err == nil && !info.IsDir() {
		return true, cleaned, targetPath, nil
	}

	if entries, err := os.ReadDir(cleaned); err == nil {
		for _, entry := range entries {
			if !entry.IsDir() {
				continue
			}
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

	return false, cleaned, targetPath, fmt.Errorf("binary '%s' not found in %s", binaryName, cleaned)
}

func findWhisperModelPath(folderPath, modelRef string) (string, bool) {
	clean := strings.TrimSpace(modelRef)
	if clean == "" {
		return "", false
	}

	// Direct relative or absolute file path check.
	if filepath.IsAbs(clean) {
		if info, err := os.Stat(clean); err == nil && !info.IsDir() {
			return clean, true
		}
	}

	candidates := []string{
		filepath.Join(folderPath, "models", clean),
		filepath.Join(folderPath, clean),
	}
	if !strings.HasSuffix(strings.ToLower(clean), ".bin") {
		candidates = append(candidates,
			filepath.Join(folderPath, "models", "ggml-"+clean+".bin"),
			filepath.Join(folderPath, "ggml-"+clean+".bin"),
			filepath.Join(folderPath, "models", clean+".bin"),
		)
	}
	for _, cand := range candidates {
		if info, err := os.Stat(cand); err == nil && !info.IsDir() {
			return cand, true
		}
	}
	return "", false
}

func scanWhisperModels(folderPath string) []dto.WhisperModelPreset {
	seen := make(map[string]bool)
	presets := make([]dto.WhisperModelPreset, 0, len(defaultWhisperPresets)+4)

	for _, p := range defaultWhisperPresets {
		copyPreset := p
		_, copyPreset.Downloaded = findWhisperModelPath(folderPath, p.FileName)
		seen[strings.ToLower(p.FileName)] = true
		presets = append(presets, copyPreset)
	}

	var customFiles []string
	for _, dir := range []string{filepath.Join(folderPath, "models"), folderPath} {
		entries, err := os.ReadDir(dir)
		if err != nil {
			continue
		}
		for _, e := range entries {
			if e.IsDir() {
				continue
			}
			name := e.Name()
			lower := strings.ToLower(name)
			if !strings.HasSuffix(lower, ".bin") || seen[lower] {
				continue
			}
			seen[lower] = true
			customFiles = append(customFiles, name)
		}
	}
	sort.Strings(customFiles)

	for _, name := range customFiles {
		sizeLabel := ""
		if p, ok := findWhisperModelPath(folderPath, name); ok {
			if info, err := os.Stat(p); err == nil {
				mb := float64(info.Size()) / (1024 * 1024)
				sizeLabel = fmt.Sprintf("%.0f MB", mb)
			}
		}
		presets = append(presets, dto.WhisperModelPreset{
			Name:       strings.TrimSuffix(name, ".bin") + " (local)",
			FileName:   name,
			SizeLabel:  sizeLabel,
			Downloaded: true,
		})
	}
	return presets
}

func (s *SttRunnerService) GetSttRunnerConfig(folderPath string) (dto.SttRunnerConfig, error) {
	activeCfg := s.getConfig()
	trimmed := strings.Trim(strings.TrimSpace(folderPath), "\"'")
	if trimmed == "" && activeCfg != nil && strings.TrimSpace(activeCfg.WhisperPath) != "" {
		trimmed = strings.Trim(strings.TrimSpace(activeCfg.WhisperPath), "\"'")
	}

	valid, resolvedPath, _, err := s.VerifyWhisperPath(trimmed)
	if !valid {
		return dto.SttRunnerConfig{}, err
	}

	models := scanWhisperModels(resolvedPath)

	port := internal.DefaultSttPort
	lang := "auto"
	useGPU := false
	activeModel := "ggml-base.bin"

	if activeCfg != nil {
		port = activeCfg.GetSttPort()
		if strings.TrimSpace(activeCfg.SttLanguage) != "" {
			lang = strings.TrimSpace(activeCfg.SttLanguage)
		}
		useGPU = activeCfg.SttUseGPU
		if strings.TrimSpace(activeCfg.SttModel) != "" {
			activeModel = strings.TrimSpace(activeCfg.SttModel)
		}
	}

	// If configured active model is not downloaded yet, prefer an already downloaded one if available.
	if _, ok := findWhisperModelPath(resolvedPath, activeModel); !ok {
		for _, m := range models {
			if m.Downloaded {
				activeModel = m.FileName
				break
			}
		}
	}

	cfg := dto.SttRunnerConfig{
		WhisperPath: resolvedPath,
		Port:        port,
		Language:    lang,
		UseGPU:      useGPU,
		Threads:     4,
		ActiveModel: activeModel,
		Models:      models,
	}

	s.mu.Lock()
	s.runnerConfig = cfg
	s.mu.Unlock()
	return cfg, nil
}

func (s *SttRunnerService) SaveSttRunnerConfig(cfg dto.SttRunnerConfig) error {
	valid, resolvedPath, _, err := s.VerifyWhisperPath(cfg.WhisperPath)
	if !valid {
		return err
	}
	cfg.WhisperPath = resolvedPath
	if cfg.Port <= 0 || cfg.Port > 65535 {
		cfg.Port = internal.DefaultSttPort
	}
	if strings.TrimSpace(cfg.Language) == "" {
		cfg.Language = "auto"
	}

	s.mu.Lock()
	s.runnerConfig = cfg
	s.mu.Unlock()

	if currentCfg := s.getConfig(); currentCfg != nil {
		currentCfg.WhisperPath = resolvedPath
		currentCfg.SttPort = cfg.Port
		currentCfg.SttLanguage = strings.TrimSpace(cfg.Language)
		currentCfg.SttUseGPU = cfg.UseGPU
		if strings.TrimSpace(cfg.ActiveModel) != "" {
			currentCfg.SttModel = strings.TrimSpace(cfg.ActiveModel)
		}
		_ = internal.SaveConfig(currentCfg)
	}
	return nil
}

func findPresetDownloadURL(modelNameOrFile string) (fileName string, downloadURL string) {
	clean := strings.TrimSpace(modelNameOrFile)
	lower := strings.ToLower(clean)
	for _, p := range defaultWhisperPresets {
		stem := strings.TrimSuffix(strings.TrimPrefix(strings.ToLower(p.FileName), "ggml-"), ".bin")
		if lower == strings.ToLower(p.FileName) || lower == stem || lower == "ggml-"+stem {
			return p.FileName, p.DownloadURL
		}
	}
	return "", ""
}

// DownloadWhisperModel downloads a curated GGML Whisper model into <whisperPath>/models/.
func (s *SttRunnerService) DownloadWhisperModel(folderPath, modelNameOrFile string) (dto.SttRunnerConfig, error) {
	valid, resolvedPath, _, err := s.VerifyWhisperPath(folderPath)
	if !valid {
		return dto.SttRunnerConfig{}, err
	}

	fileName, downloadURL := findPresetDownloadURL(modelNameOrFile)
	if downloadURL == "" {
		return dto.SttRunnerConfig{}, fmt.Errorf("no built-in download URL for %q (place custom .bin files directly in %s)", modelNameOrFile, filepath.Join(resolvedPath, "models"))
	}

	s.mu.Lock()
	if s.downloading {
		s.mu.Unlock()
		return dto.SttRunnerConfig{}, fmt.Errorf("a model download is already in progress")
	}
	s.downloading = true
	s.status.DownloadingModel = fileName
	s.status.DownloadProgress = 0
	s.status.Error = ""
	s.mu.Unlock()
	s.emitStatus()

	defer func() {
		s.mu.Lock()
		s.downloading = false
		s.status.DownloadingModel = ""
		s.status.DownloadProgress = 0
		s.mu.Unlock()
		s.emitStatus()
	}()

	modelsDir := filepath.Join(resolvedPath, "models")
	if err := os.MkdirAll(modelsDir, 0755); err != nil {
		return dto.SttRunnerConfig{}, fmt.Errorf("failed creating models directory: %w", err)
	}

	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: 30 * time.Minute}
	}

	s.appendLog(fmt.Sprintf("[System] Downloading %s...", fileName))
	resp, err := client.Get(downloadURL)
	if err != nil {
		return dto.SttRunnerConfig{}, fmt.Errorf("failed downloading %s: %w", fileName, err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return dto.SttRunnerConfig{}, fmt.Errorf("download failed with status %d", resp.StatusCode)
	}

	destPath := filepath.Join(modelsDir, fileName)
	tmpPath := destPath + ".tmp"
	out, err := os.Create(tmpPath)
	if err != nil {
		return dto.SttRunnerConfig{}, fmt.Errorf("failed creating temp model file: %w", err)
	}

	totalBytes := resp.ContentLength
	var written int64
	buf := make([]byte, 64*1024)
	lastPct := -1

	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, wErr := out.Write(buf[:n]); wErr != nil {
				_ = out.Close()
				_ = os.Remove(tmpPath)
				return dto.SttRunnerConfig{}, fmt.Errorf("failed writing model file: %w", wErr)
			}
			written += int64(n)
			if totalBytes > 0 {
				pct := int((written * 100) / totalBytes)
				if pct != lastPct && (pct%5 == 0 || pct == 100) {
					lastPct = pct
					s.mu.Lock()
					s.status.DownloadProgress = pct
					s.mu.Unlock()
					s.emitStatus()
				}
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			_ = out.Close()
			_ = os.Remove(tmpPath)
			return dto.SttRunnerConfig{}, fmt.Errorf("download interrupted: %w", readErr)
		}
	}

	if err := out.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return dto.SttRunnerConfig{}, err
	}
	if err := os.Rename(tmpPath, destPath); err != nil {
		_ = os.Remove(tmpPath)
		return dto.SttRunnerConfig{}, fmt.Errorf("failed finalizing model file: %w", err)
	}

	s.appendLog(fmt.Sprintf("[System] Downloaded %s (%.1f MB)", fileName, float64(written)/(1024*1024)))
	if currentCfg := s.getConfig(); currentCfg != nil {
		currentCfg.SttModel = fileName
		currentCfg.WhisperPath = resolvedPath
		_ = internal.SaveConfig(currentCfg)
	}
	return s.GetSttRunnerConfig(resolvedPath)
}

func validateSafeModelFileName(fileName, expectedExt string) (string, error) {
	clean := strings.TrimSpace(fileName)
	if clean == "" || clean == "." || clean == ".." {
		return "", fmt.Errorf("invalid model filename")
	}
	if strings.ContainsAny(clean, `/\`) || filepath.Base(clean) != clean {
		return "", fmt.Errorf("invalid model filename: %q", fileName)
	}
	if !strings.HasSuffix(strings.ToLower(clean), expectedExt) {
		return "", fmt.Errorf("model filename must end with %s", expectedExt)
	}
	return clean, nil
}

func resolveExistingModelFile(folderPath, cleanName string) (string, bool) {
	for _, dir := range []string{filepath.Join(folderPath, "models"), folderPath} {
		cand := filepath.Join(dir, cleanName)
		if info, err := os.Stat(cand); err == nil && !info.IsDir() {
			return cand, true
		}
	}
	return "", false
}

// DeleteWhisperModel deletes a downloaded GGML Whisper model (.bin) when it is not actively running.
func (s *SttRunnerService) DeleteWhisperModel(folderPath, modelFileName string) (dto.SttRunnerConfig, error) {
	cleanName, err := validateSafeModelFileName(modelFileName, ".bin")
	if err != nil {
		return dto.SttRunnerConfig{}, err
	}

	s.mu.Lock()
	downloading := s.downloading
	isRunningActive := s.status.IsRunning && strings.EqualFold(strings.TrimSpace(s.status.ActiveModel), cleanName)
	s.mu.Unlock()

	if downloading {
		return dto.SttRunnerConfig{}, fmt.Errorf("cannot delete a model while a download is in progress")
	}
	if isRunningActive {
		return dto.SttRunnerConfig{}, fmt.Errorf("stop whisper-server before deleting the currently running model (%s)", cleanName)
	}

	valid, resolvedPath, _, err := s.VerifyWhisperPath(folderPath)
	if !valid {
		return dto.SttRunnerConfig{}, err
	}

	targetPath, ok := resolveExistingModelFile(resolvedPath, cleanName)
	if !ok {
		return dto.SttRunnerConfig{}, fmt.Errorf("whisper model %q not found on disk", cleanName)
	}

	if err := os.Remove(targetPath); err != nil {
		return dto.SttRunnerConfig{}, fmt.Errorf("failed deleting %s: %w", cleanName, err)
	}

	s.appendLog(fmt.Sprintf("[System] Deleted model %s", cleanName))
	if currentCfg := s.getConfig(); currentCfg != nil && strings.EqualFold(strings.TrimSpace(currentCfg.SttModel), cleanName) {
		remaining := scanWhisperModels(resolvedPath)
		nextActive := "ggml-base.bin"
		for _, m := range remaining {
			if m.Downloaded {
				nextActive = m.FileName
				break
			}
		}
		currentCfg.SttModel = nextActive
		_ = internal.SaveConfig(currentCfg)
	}

	return s.GetSttRunnerConfig(resolvedPath)
}

func (s *SttRunnerService) StartWhisperServer(cfg dto.SttRunnerConfig) error {
	s.mu.Lock()
	if s.status.IsRunning && s.cmd != nil && s.cmd.Process != nil {
		pid := s.cmd.Process.Pid
		s.mu.Unlock()
		return fmt.Errorf("whisper-server is already running (PID: %d)", pid)
	}
	s.mu.Unlock()

	valid, resolvedPath, binaryPath, err := s.VerifyWhisperPath(cfg.WhisperPath)
	if !valid {
		return err
	}
	cfg.WhisperPath = resolvedPath

	if err := s.SaveSttRunnerConfig(cfg); err != nil {
		return err
	}

	modelPath, ok := findWhisperModelPath(resolvedPath, cfg.ActiveModel)
	if !ok {
		return fmt.Errorf("whisper model '%s' not found locally; click Download first or place .bin inside %s", cfg.ActiveModel, filepath.Join(resolvedPath, "models"))
	}

	port := cfg.Port
	if port <= 0 || port > 65535 {
		port = internal.DefaultSttPort
	}
	lang := strings.TrimSpace(cfg.Language)
	if lang == "" {
		lang = "auto"
	}

	args := []string{
		"-m", modelPath,
		"--host", "127.0.0.1",
		"--port", strconv.Itoa(port),
		"-l", lang,
	}
	if !cfg.UseGPU {
		args = append(args, "--no-gpu")
	}
	if cfg.Threads > 0 {
		args = append(args, "-t", strconv.Itoa(cfg.Threads))
	}

	cmd := exec.Command(binaryPath, args...)
	cmd.Dir = resolvedPath
	configureProcessAttributes(cmd)

	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		return fmt.Errorf("failed creating whisper stdout pipe: %w", err)
	}
	stderrPipe, err := cmd.StderrPipe()
	if err != nil {
		return fmt.Errorf("failed creating whisper stderr pipe: %w", err)
	}

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed starting whisper-server: %w", err)
	}

	s.mu.Lock()
	s.cmd = cmd
	s.status = dto.SttRunnerStatus{
		IsRunning:   true,
		PID:         cmd.Process.Pid,
		Port:        port,
		ActiveModel: filepath.Base(modelPath),
	}
	s.recentLogs = make([]string, 0, 50)
	s.mu.Unlock()

	s.appendLog(fmt.Sprintf("[System] Started whisper-server (PID: %d, Port: %d, Model: %s)", cmd.Process.Pid, port, filepath.Base(modelPath)))
	s.emitStatus()

	go s.streamLogs(stdoutPipe)
	go s.streamLogs(stderrPipe)

	go func() {
		waitErr := cmd.Wait()
		s.mu.Lock()
		s.status.IsRunning = false
		s.status.PID = 0
		if waitErr != nil {
			s.status.Error = waitErr.Error()
		}
		s.cmd = nil
		s.mu.Unlock()

		s.appendLog(fmt.Sprintf("[System] whisper-server stopped%s", formatWaitErr(waitErr)))
		s.emitStatus()
	}()

	return nil
}

func (s *SttRunnerService) StopWhisperServer() error {
	s.mu.Lock()
	if s.cmd == nil || s.cmd.Process == nil {
		s.status.IsRunning = false
		s.status.PID = 0
		s.mu.Unlock()
		s.emitStatus()
		return nil
	}

	cmd := s.cmd
	pid := cmd.Process.Pid
	s.status.IsRunning = false
	s.status.PID = 0
	s.cmd = nil
	s.mu.Unlock()

	err := killProcessTree(cmd, pid)
	s.appendLog(fmt.Sprintf("[System] Stopped whisper-server (PID: %d)", pid))
	s.emitStatus()
	return err
}

func (s *SttRunnerService) Shutdown() {
	_ = s.StopWhisperServer()
}

func (s *SttRunnerService) appendLog(line string) {
	s.logMu.Lock()
	defer s.logMu.Unlock()
	if len(s.recentLogs) >= 50 {
		s.recentLogs = s.recentLogs[1:]
	}
	s.recentLogs = append(s.recentLogs, line)
}

func (s *SttRunnerService) streamLogs(r io.Reader) {
	scanner := bufio.NewScanner(r)
	for scanner.Scan() {
		s.appendLog(scanner.Text())
	}
	if err := scanner.Err(); err != nil {
    	fmt.Println("error reading input: ", err)
	}
}

func (s *SttRunnerService) GetSttRunnerStatus() dto.SttRunnerStatus {
	s.mu.Lock()
	st := s.status
	s.mu.Unlock()

	s.logMu.RLock()
	st.RecentLogs = make([]string, len(s.recentLogs))
	copy(st.RecentLogs, s.recentLogs)
	s.logMu.RUnlock()
	return st
}

func (s *SttRunnerService) emitStatus() {
	if internal.AppCtx != nil {
		wailsRuntime.EventsEmit(internal.AppCtx, "stt_status_change", s.GetSttRunnerStatus())
	}
}

// GetWhisperEngineOptions returns available whisper.cpp binary packages for the current OS/arch.
func (s *SttRunnerService) GetWhisperEngineOptions() ([]dto.EngineInstallOption, error) {
	var releasePtr *githubReleasePayload
	if runtime.GOOS == "windows" {
		release, err := fetchGitHubLatestRelease(s.httpClient, whisperReleasesAPIURL)
		if err != nil {
			return nil, fmt.Errorf("failed fetching whisper.cpp releases: %w", err)
		}
		releasePtr = &release
	}
	options := matchWhisperOptions(releasePtr, runtime.GOOS, runtime.GOARCH)
	if len(options) == 0 {
		return nil, fmt.Errorf("no prebuilt whisper.cpp binaries found for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	return options, nil
}

// DownloadWhisperEngine downloads, extracts, and activates the chosen whisper.cpp engine package.
func (s *SttRunnerService) DownloadWhisperEngine(optionID string) (dto.SttRunnerConfig, error) {
	s.mu.Lock()
	if s.downloading {
		s.mu.Unlock()
		return dto.SttRunnerConfig{}, fmt.Errorf("a download is already in progress")
	}
	if s.status.IsRunning {
		s.mu.Unlock()
		return dto.SttRunnerConfig{}, fmt.Errorf("stop whisper-server before downloading or replacing the engine")
	}
	s.downloading = true
	s.status.Error = ""
	s.mu.Unlock()
	s.emitStatus()

	defer func() {
		s.mu.Lock()
		s.downloading = false
		s.mu.Unlock()
		s.emitStatus()
	}()

	options, err := s.GetWhisperEngineOptions()
	if err != nil {
		return dto.SttRunnerConfig{}, err
	}
	selected, ok := findEngineOptionByID(options, optionID)
	if !ok {
		return dto.SttRunnerConfig{}, fmt.Errorf("unknown whisper.cpp engine option %q", optionID)
	}

	destDir := internal.ResolveEngineDir("whisper")
	if err := installEngineOption(s.httpClient, "whisper", selected, destDir); err != nil {
		return dto.SttRunnerConfig{}, err
	}

	valid, resolvedPath, _, verifyErr := s.VerifyWhisperPath(destDir)
	if !valid {
		return dto.SttRunnerConfig{}, fmt.Errorf("downloaded whisper.cpp package could not be verified: %w", verifyErr)
	}

	if currentCfg := s.getConfig(); currentCfg != nil {
		currentCfg.WhisperPath = resolvedPath
		_ = internal.SaveConfig(currentCfg)
	}
	return s.GetSttRunnerConfig(resolvedPath)
}
