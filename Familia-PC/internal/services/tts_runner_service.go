package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

var defaultPiperPresets = []dto.PiperModelPreset{
	{
		Name:        "en_GB Cori Medium (~63 MB, UK Female)",
		FileName:    "en_GB-cori-medium.onnx",
		DownloadURL: "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/cori/medium/en_GB-cori-medium.onnx",
		ConfigURL:   "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/cori/medium/en_GB-cori-medium.onnx.json",
		SizeLabel:   "~63 MB",
	},
	{
		Name:        "en_GB Alan Medium (~63 MB, UK Male)",
		FileName:    "en_GB-alan-medium.onnx",
		DownloadURL: "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/alan/medium/en_GB-alan-medium.onnx",
		ConfigURL:   "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/alan/medium/en_GB-alan-medium.onnx.json",
		SizeLabel:   "~63 MB",
	},
	{
		Name:        "en_GB VCTK Medium (~77 MB, 109 UK Speakers)",
		FileName:    "en_GB-vctk-medium.onnx",
		DownloadURL: "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/vctk/medium/en_GB-vctk-medium.onnx",
		ConfigURL:   "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/vctk/medium/en_GB-vctk-medium.onnx.json",
		SizeLabel:   "~77 MB",
		Note:        "Multi-speaker VCTK requires piper1-gpl (piper_exe)",
	},
	{
		Name:        "en_US Amy Medium (~63 MB, US Female)",
		FileName:    "en_US-amy-medium.onnx",
		DownloadURL: "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/amy/medium/en_US-amy-medium.onnx",
		ConfigURL:   "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/amy/medium/en_US-amy-medium.onnx.json",
		SizeLabel:   "~63 MB",
	},
	{
		Name:        "en_US Ryan Medium (~63 MB, US Male)",
		FileName:    "en_US-ryan-medium.onnx",
		DownloadURL: "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ryan/medium/en_US-ryan-medium.onnx",
		ConfigURL:   "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ryan/medium/en_US-ryan-medium.onnx.json",
		SizeLabel:   "~63 MB",
	},
	{
		Name:        "en_US LibriTTS-R Medium (~77 MB, 904 US Speakers)",
		FileName:    "en_US-libritts_r-medium.onnx",
		DownloadURL: "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx",
		ConfigURL:   "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/libritts_r/medium/en_US-libritts_r-medium.onnx.json",
		SizeLabel:   "~77 MB",
		Note:        "904 speakers (choose via Speaker ID)",
	},
}

type TtsRunnerService struct {
	mu              sync.Mutex
	cfg             *internal.Config
	followGlobalCfg bool
	httpClient      *http.Client
	status          dto.TtsRunnerStatus
	runnerConfig    dto.TtsRunnerConfig
	downloading     bool
}

func NewTtsRunnerService(cfg *internal.Config) *TtsRunnerService {
	followGlobal := cfg == nil || cfg == internal.AppConfig
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &TtsRunnerService{
		cfg:             cfg,
		followGlobalCfg: followGlobal,
	}
}

func (s *TtsRunnerService) getConfig() *internal.Config {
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

func piperBinaryCandidates() []string {
	if runtime.GOOS == "windows" {
		return []string{"piper_exe.exe", "piper.exe"}
	}
	return []string{"piper_exe", "piper"}
}

func findPiperExecutableInDir(dir string) (string, string, bool) {
	for _, bin := range piperBinaryCandidates() {
		cand := filepath.Join(dir, bin)
		if info, err := os.Stat(cand); err == nil && !info.IsDir() {
			return cand, bin, true
		}
	}
	return "", "", false
}

// VerifyPiperPath searches folderPath (and bin / install/bin / direct subfolders) for piper_exe or piper.
func (s *TtsRunnerService) VerifyPiperPath(folderPath string) (bool, string, string, error) {
	trimmed := strings.Trim(strings.TrimSpace(folderPath), "\"'")
	if trimmed == "" {
		return false, "", "", fmt.Errorf("folder path cannot be empty")
	}

	cleaned := filepath.Clean(trimmed)
	base := filepath.Base(cleaned)
	for _, bin := range piperBinaryCandidates() {
		if strings.EqualFold(base, bin) {
			cleaned = filepath.Dir(cleaned)
			break
		}
	}

	if target, _, ok := findPiperExecutableInDir(cleaned); ok {
		return true, cleaned, target, nil
	}

	searchDirs := []string{
		filepath.Join(cleaned, "bin"),
		filepath.Join(cleaned, "install", "bin"),
	}
	if entries, err := os.ReadDir(cleaned); err == nil {
		for _, entry := range entries {
			if !entry.IsDir() {
				continue
			}
			subDir := filepath.Join(cleaned, entry.Name())
			searchDirs = append(searchDirs, subDir, filepath.Join(subDir, "bin"))
		}
	}
	for _, dir := range searchDirs {
		if target, _, ok := findPiperExecutableInDir(dir); ok {
			return true, dir, target, nil
		}
	}

	candidates := strings.Join(piperBinaryCandidates(), " or ")
	return false, cleaned, filepath.Join(cleaned, piperBinaryCandidates()[0]), fmt.Errorf("binary '%s' not found in %s", candidates, cleaned)
}

func findPiperModelPath(folderPath, modelRef string) (string, bool) {
	clean := strings.TrimSpace(modelRef)
	if clean == "" {
		return "", false
	}

	if filepath.IsAbs(clean) {
		if info, err := os.Stat(clean); err == nil && !info.IsDir() {
			return clean, true
		}
	}

	candidates := []string{
		filepath.Join(folderPath, "models", clean),
		filepath.Join(folderPath, clean),
	}
	if !strings.HasSuffix(strings.ToLower(clean), ".onnx") {
		candidates = append(candidates,
			filepath.Join(folderPath, "models", clean+".onnx"),
			filepath.Join(folderPath, clean+".onnx"),
		)
	}
	for _, cand := range candidates {
		if info, err := os.Stat(cand); err == nil && !info.IsDir() {
			return cand, true
		}
	}
	return "", false
}

type piperVoiceMetadata struct {
	NumSpeakers  int            `json:"num_speakers"`
	SpeakerIDMap map[string]int `json:"speaker_id_map"`
}

func ParsePiperModelSpeakers(modelPath string) (int, []dto.PiperSpeakerOption) {
	if strings.TrimSpace(modelPath) == "" {
		return 1, nil
	}
	cfgPath := modelPath + ".json"
	data, err := os.ReadFile(cfgPath)
	if err != nil {
		return 1, nil
	}
	var meta piperVoiceMetadata
	if err := json.Unmarshal(data, &meta); err != nil {
		return 1, nil
	}

	numSpeakers := meta.NumSpeakers
	var options []dto.PiperSpeakerOption
	if len(meta.SpeakerIDMap) > 0 {
		options = make([]dto.PiperSpeakerOption, 0, len(meta.SpeakerIDMap))
		for name, id := range meta.SpeakerIDMap {
			options = append(options, dto.PiperSpeakerOption{ID: id, Name: name})
		}
		sort.Slice(options, func(i, j int) bool {
			if options[i].ID != options[j].ID {
				return options[i].ID < options[j].ID
			}
			return options[i].Name < options[j].Name
		})
		if numSpeakers < len(options) {
			numSpeakers = len(options)
		}
	}
	if numSpeakers <= 0 {
		numSpeakers = 1
	}
	// Cap UI dropdown list at 200 options so huge 904-speaker models stay snappy; numeric SID input still handles any ID.
	if len(options) > 200 {
		options = options[:200]
	}
	return numSpeakers, options
}

func scanPiperModels(folderPath string) []dto.PiperModelPreset {
	seen := make(map[string]bool)
	presets := make([]dto.PiperModelPreset, 0, len(defaultPiperPresets)+4)

	for _, p := range defaultPiperPresets {
		copyPreset := p
		_, copyPreset.Downloaded = findPiperModelPath(folderPath, p.FileName)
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
			if !strings.HasSuffix(lower, ".onnx") || seen[lower] {
				continue
			}
			seen[lower] = true
			customFiles = append(customFiles, name)
		}
	}
	sort.Strings(customFiles)

	for _, name := range customFiles {
		sizeLabel := ""
		if p, ok := findPiperModelPath(folderPath, name); ok {
			if info, err := os.Stat(p); err == nil {
				mb := float64(info.Size()) / (1024 * 1024)
				sizeLabel = fmt.Sprintf("%.0f MB", mb)
			}
		}
		presets = append(presets, dto.PiperModelPreset{
			Name:       strings.TrimSuffix(name, ".onnx") + " (local)",
			FileName:   name,
			SizeLabel:  sizeLabel,
			Downloaded: true,
		})
	}
	return presets
}

func (s *TtsRunnerService) GetTtsRunnerConfig(folderPath string) (dto.TtsRunnerConfig, error) {
	activeCfg := s.getConfig()
	trimmed := strings.Trim(strings.TrimSpace(folderPath), "\"'")
	if trimmed == "" && activeCfg != nil && strings.TrimSpace(activeCfg.PiperPath) != "" {
		trimmed = strings.Trim(strings.TrimSpace(activeCfg.PiperPath), "\"'")
	}

	valid, resolvedPath, _, err := s.VerifyPiperPath(trimmed)
	if !valid {
		return dto.TtsRunnerConfig{}, err
	}

	models := scanPiperModels(resolvedPath)

	activeModel := "en_GB-cori-medium.onnx"
	if activeCfg != nil && strings.TrimSpace(activeCfg.TtsModel) != "" {
		activeModel = strings.TrimSpace(activeCfg.TtsModel)
	}

	activeModelPath, ok := findPiperModelPath(resolvedPath, activeModel)
	if !ok {
		for _, m := range models {
			if m.Downloaded {
				activeModel = m.FileName
				activeModelPath, _ = findPiperModelPath(resolvedPath, activeModel)
				break
			}
		}
	}

	numSpeakers, speakerOpts := ParsePiperModelSpeakers(activeModelPath)

	cfg := dto.TtsRunnerConfig{
		PiperPath:           resolvedPath,
		ActiveModel:         activeModel,
		ActiveModelSpeakers: numSpeakers,
		SpeakerOptions:      speakerOpts,
		Models:              models,
	}

	s.mu.Lock()
	s.runnerConfig = cfg
	s.mu.Unlock()
	return cfg, nil
}

func (s *TtsRunnerService) SaveTtsRunnerConfig(cfg dto.TtsRunnerConfig) error {
	valid, resolvedPath, _, err := s.VerifyPiperPath(cfg.PiperPath)
	if !valid {
		return err
	}
	cfg.PiperPath = resolvedPath

	s.mu.Lock()
	s.runnerConfig = cfg
	s.mu.Unlock()

	if currentCfg := s.getConfig(); currentCfg != nil {
		currentCfg.PiperPath = resolvedPath
		if strings.TrimSpace(cfg.ActiveModel) != "" {
			currentCfg.TtsModel = strings.TrimSpace(cfg.ActiveModel)
		}
		_ = internal.SaveConfig(currentCfg)
	}
	return nil
}

func findPiperPresetURLs(modelNameOrFile string) (fileName, modelURL, configURL string) {
	clean := strings.TrimSpace(modelNameOrFile)
	lower := strings.ToLower(clean)
	for _, p := range defaultPiperPresets {
		stem := strings.TrimSuffix(strings.ToLower(p.FileName), ".onnx")
		if lower == strings.ToLower(p.FileName) || lower == stem {
			return p.FileName, p.DownloadURL, p.ConfigURL
		}
	}
	return "", "", ""
}

func downloadFileWithProgress(client *http.Client, rawURL, destPath string, onProgress func(pct int)) (int64, error) {
	resp, err := client.Get(rawURL)
	if err != nil {
		return 0, err
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return 0, fmt.Errorf("download failed with status %d", resp.StatusCode)
	}

	tmpPath := destPath + ".part"
	out, err := os.Create(tmpPath)
	if err != nil {
		return 0, fmt.Errorf("failed creating temp file: %w", err)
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
				return 0, fmt.Errorf("failed writing file: %w", wErr)
			}
			written += int64(n)
			if onProgress != nil && totalBytes > 0 {
				pct := int((written * 100) / totalBytes)
				if pct != lastPct && (pct%5 == 0 || pct == 100) {
					lastPct = pct
					onProgress(pct)
				}
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			_ = out.Close()
			_ = os.Remove(tmpPath)
			return 0, fmt.Errorf("download interrupted: %w", readErr)
		}
	}

	if err := out.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return 0, err
	}
	if err := os.Rename(tmpPath, destPath); err != nil {
		_ = os.Remove(tmpPath)
		return 0, fmt.Errorf("failed finalizing file: %w", err)
	}
	return written, nil
}

// DownloadPiperModel downloads a curated Piper voice (.onnx + .onnx.json) into <piperPath>/models/.
func (s *TtsRunnerService) DownloadPiperModel(folderPath, modelNameOrFile string) (dto.TtsRunnerConfig, error) {
	valid, resolvedPath, _, err := s.VerifyPiperPath(folderPath)
	if !valid {
		return dto.TtsRunnerConfig{}, err
	}

	fileName, modelURL, configURL := findPiperPresetURLs(modelNameOrFile)
	if modelURL == "" || configURL == "" {
		return dto.TtsRunnerConfig{}, fmt.Errorf("no built-in download URL for %q (place custom .onnx and .onnx.json files in %s)", modelNameOrFile, filepath.Join(resolvedPath, "models"))
	}

	s.mu.Lock()
	if s.downloading {
		s.mu.Unlock()
		return dto.TtsRunnerConfig{}, fmt.Errorf("a voice model download is already in progress")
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
		return dto.TtsRunnerConfig{}, fmt.Errorf("failed creating models directory: %w", err)
	}

	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: 30 * time.Minute}
	}

	destModel := filepath.Join(modelsDir, fileName)
	destConfig := destModel + ".json"

	if _, err := downloadFileWithProgress(client, modelURL, destModel, func(pct int) {
		s.mu.Lock()
		s.status.DownloadProgress = pct
		s.mu.Unlock()
		s.emitStatus()
	}); err != nil {
		return dto.TtsRunnerConfig{}, fmt.Errorf("failed downloading %s: %w", fileName, err)
	}

	if _, err := downloadFileWithProgress(client, configURL, destConfig, nil); err != nil {
		_ = os.Remove(destModel)
		return dto.TtsRunnerConfig{}, fmt.Errorf("failed downloading %s.json: %w", fileName, err)
	}

	if currentCfg := s.getConfig(); currentCfg != nil {
		currentCfg.TtsModel = fileName
		currentCfg.PiperPath = resolvedPath
		_ = internal.SaveConfig(currentCfg)
	}
	return s.GetTtsRunnerConfig(resolvedPath)
}

// DeletePiperModel deletes a downloaded Piper voice (.onnx and companion .onnx.json) from the Piper directory.
func (s *TtsRunnerService) DeletePiperModel(folderPath, modelFileName string) (dto.TtsRunnerConfig, error) {
	cleanName, err := validateSafeModelFileName(modelFileName, ".onnx")
	if err != nil {
		return dto.TtsRunnerConfig{}, err
	}

	s.mu.Lock()
	downloading := s.downloading
	s.mu.Unlock()
	if downloading {
		return dto.TtsRunnerConfig{}, fmt.Errorf("cannot delete a voice model while a download is in progress")
	}

	valid, resolvedPath, _, err := s.VerifyPiperPath(folderPath)
	if !valid {
		return dto.TtsRunnerConfig{}, err
	}

	targetPath, ok := resolveExistingModelFile(resolvedPath, cleanName)
	if !ok {
		return dto.TtsRunnerConfig{}, fmt.Errorf("piper voice model %q not found on disk", cleanName)
	}

	if err := os.Remove(targetPath); err != nil {
		return dto.TtsRunnerConfig{}, fmt.Errorf("failed deleting %s: %w", cleanName, err)
	}
	if err := os.Remove(targetPath + ".json"); err != nil && !os.IsNotExist(err) {
		return dto.TtsRunnerConfig{}, fmt.Errorf("deleted %s, but failed removing %s.json: %w", cleanName, cleanName, err)
	}

	if currentCfg := s.getConfig(); currentCfg != nil && strings.EqualFold(strings.TrimSpace(currentCfg.TtsModel), cleanName) {
		remaining := scanPiperModels(resolvedPath)
		nextActive := "en_GB-cori-medium.onnx"
		for _, m := range remaining {
			if m.Downloaded {
				nextActive = m.FileName
				break
			}
		}
		currentCfg.TtsModel = nextActive
		currentCfg.TtsSid = 0
		_ = internal.SaveConfig(currentCfg)
	}

	return s.GetTtsRunnerConfig(resolvedPath)
}

func (s *TtsRunnerService) GetTtsRunnerStatus() dto.TtsRunnerStatus {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.status
}

func (s *TtsRunnerService) emitStatus() {
	if internal.AppCtx == nil {
		return
	}
	wailsRuntime.EventsEmit(internal.AppCtx, "tts_status_change", s.GetTtsRunnerStatus())
}

// GetPiperEngineOptions returns available Piper TTS binary packages for the current OS/arch.
func (s *TtsRunnerService) GetPiperEngineOptions() ([]dto.EngineInstallOption, error) {
	options := matchPiperOptions(runtime.GOOS, runtime.GOARCH)
	if len(options) == 0 {
		return nil, fmt.Errorf("no prebuilt Piper binaries found for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	return options, nil
}

// DownloadPiperEngine downloads, extracts, and activates the chosen Piper engine package.
func (s *TtsRunnerService) DownloadPiperEngine(optionID string) (dto.TtsRunnerConfig, error) {
	s.mu.Lock()
	if s.downloading {
		s.mu.Unlock()
		return dto.TtsRunnerConfig{}, fmt.Errorf("a download is already in progress")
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

	options, err := s.GetPiperEngineOptions()
	if err != nil {
		return dto.TtsRunnerConfig{}, err
	}
	selected, ok := findEngineOptionByID(options, optionID)
	if !ok {
		return dto.TtsRunnerConfig{}, fmt.Errorf("unknown Piper engine option %q", optionID)
	}

	destDir := internal.ResolveEngineDir("piper")
	if err := installEngineOption(s.httpClient, "piper", selected, destDir); err != nil {
		return dto.TtsRunnerConfig{}, err
	}

	valid, resolvedPath, _, verifyErr := s.VerifyPiperPath(destDir)
	if !valid {
		return dto.TtsRunnerConfig{}, fmt.Errorf("downloaded Piper package could not be verified: %w", verifyErr)
	}

	if currentCfg := s.getConfig(); currentCfg != nil {
		currentCfg.PiperPath = resolvedPath
		_ = internal.SaveConfig(currentCfg)
	}
	return s.GetTtsRunnerConfig(resolvedPath)
}
