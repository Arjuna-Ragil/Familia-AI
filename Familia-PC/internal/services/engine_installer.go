package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	llamaReleasesAPIURL    = "https://api.github.com/repos/ggml-org/llama.cpp/releases/latest"
	whisperReleasesAPIURL  = "https://api.github.com/repos/ggml-org/whisper.cpp/releases/latest"
	familiaEnginesBaseURL  = "https://github.com/Arjuna-Ragil/Familia/releases/download/engines-latest"
	releaseCacheTTL        = 10 * time.Minute
)

type githubReleaseAsset struct {
	Name               string `json:"name"`
	BrowserDownloadURL string `json:"browser_download_url"`
	Size               int64  `json:"size"`
}

type githubReleasePayload struct {
	TagName string               `json:"tag_name"`
	Assets  []githubReleaseAsset `json:"assets"`
}

type cachedReleaseEntry struct {
	fetchedAt time.Time
	payload   githubReleasePayload
}

var (
	releaseCacheMu sync.Mutex
	releaseCache   = make(map[string]cachedReleaseEntry)
)

func formatBytesMB(bytes int64) string {
	if bytes <= 0 {
		return ""
	}
	mb := float64(bytes) / (1024 * 1024)
	if mb >= 1024 {
		return fmt.Sprintf("%.1f GB", mb/1024)
	}
	return fmt.Sprintf("~%.0f MB", mb)
}

func fetchGitHubLatestRelease(client *http.Client, apiURL string) (githubReleasePayload, error) {
	releaseCacheMu.Lock()
	if entry, ok := releaseCache[apiURL]; ok && time.Since(entry.fetchedAt) < releaseCacheTTL {
		releaseCacheMu.Unlock()
		return entry.payload, nil
	}
	releaseCacheMu.Unlock()

	if client == nil {
		client = &http.Client{Timeout: 30 * time.Second}
	}
	req, err := http.NewRequest(http.MethodGet, apiURL, nil)
	if err != nil {
		return githubReleasePayload{}, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "Familia-PC")

	resp, err := client.Do(req)
	if err != nil {
		return githubReleasePayload{}, fmt.Errorf("failed querying GitHub releases (%s): %w", apiURL, err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return githubReleasePayload{}, fmt.Errorf("GitHub API status %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var payload githubReleasePayload
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return githubReleasePayload{}, fmt.Errorf("failed parsing GitHub release JSON: %w", err)
	}

	releaseCacheMu.Lock()
	releaseCache[apiURL] = cachedReleaseEntry{fetchedAt: time.Now(), payload: payload}
	releaseCacheMu.Unlock()
	return payload, nil
}

func normalizeArchToken(goarch string) string {
	switch strings.ToLower(goarch) {
	case "amd64":
		return "x64"
	case "arm64":
		return "arm64"
	default:
		return goarch
	}
}

func matchLlamaOptions(release githubReleasePayload, goos, goarch string) []dto.EngineInstallOption {
	archTok := normalizeArchToken(goarch)
	tagLabel := strings.TrimSpace(release.TagName)

	findAsset := func(pred func(lower string, a githubReleaseAsset) bool) (githubReleaseAsset, bool) {
		for _, a := range release.Assets {
			lower := strings.ToLower(a.Name)
			if pred(lower, a) {
				return a, true
			}
		}
		return githubReleaseAsset{}, false
	}

	var options []dto.EngineInstallOption

	switch goos {
	case "windows":
		if a, ok := findAsset(func(l string, _ githubReleaseAsset) bool {
			return strings.HasSuffix(l, ".zip") && !strings.HasPrefix(l, "cudart-") &&
				strings.Contains(l, "-bin-win-vulkan-"+archTok)
		}); ok {
			options = append(options, dto.EngineInstallOption{
				ID:          "win-vulkan",
				Label:       fmt.Sprintf("GPU (Vulkan) — Windows %s", archTok),
				Description: "Recommended for most Intel / AMD / NVIDIA GPUs (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(a.Size),
				Recommended: true,
				AssetNames:  []string{a.Name},
				AssetURLs:   []string{a.BrowserDownloadURL},
			})
		}
		if a, ok := findAsset(func(l string, _ githubReleaseAsset) bool {
			return strings.HasSuffix(l, ".zip") && !strings.HasPrefix(l, "cudart-") &&
				strings.Contains(l, "-bin-win-cpu-"+archTok)
		}); ok {
			options = append(options, dto.EngineInstallOption{
				ID:          "win-cpu",
				Label:       fmt.Sprintf("CPU Only — Windows %s", archTok),
				Description: "Runs on any CPU without GPU drivers (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(a.Size),
				Recommended: len(options) == 0,
				AssetNames:  []string{a.Name},
				AssetURLs:   []string{a.BrowserDownloadURL},
			})
		}
		if cuda, ok := findAsset(func(l string, _ githubReleaseAsset) bool {
			return strings.HasSuffix(l, ".zip") && !strings.HasPrefix(l, "cudart-") &&
				strings.Contains(l, "-bin-win-cuda-") && strings.HasSuffix(l, "-"+archTok+".zip")
		}); ok {
			names := []string{cuda.Name}
			urls := []string{cuda.BrowserDownloadURL}
			totalSize := cuda.Size
			// Pair matching CUDA runtime DLL bundle if published alongside llama-*cuda*.zip.
			if cudart, hasRT := findAsset(func(l string, _ githubReleaseAsset) bool {
				return strings.HasPrefix(l, "cudart-llama-") && strings.Contains(l, "-win-cuda-") &&
					strings.HasSuffix(l, "-"+archTok+".zip")
			}); hasRT {
				names = append(names, cudart.Name)
				urls = append(urls, cudart.BrowserDownloadURL)
				totalSize += cudart.Size
			}
			options = append(options, dto.EngineInstallOption{
				ID:          "win-cuda",
				Label:       fmt.Sprintf("NVIDIA CUDA — Windows %s", archTok),
				Description: "Fastest on NVIDIA RTX/GTX GPUs (includes CUDA runtime, " + tagLabel + ")",
				SizeLabel:   formatBytesMB(totalSize),
				AssetNames:  names,
				AssetURLs:   urls,
			})
		}

	case "linux":
		if a, ok := findAsset(func(l string, _ githubReleaseAsset) bool {
			return strings.HasSuffix(l, ".tar.gz") && !strings.HasPrefix(l, "cudart-") &&
				strings.Contains(l, "-bin-ubuntu-vulkan-"+archTok)
		}); ok {
			options = append(options, dto.EngineInstallOption{
				ID:          "linux-vulkan",
				Label:       fmt.Sprintf("GPU (Vulkan) — Linux %s", archTok),
				Description: "Universal GPU acceleration (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(a.Size),
				Recommended: true,
				AssetNames:  []string{a.Name},
				AssetURLs:   []string{a.BrowserDownloadURL},
			})
		}
		if a, ok := findAsset(func(l string, _ githubReleaseAsset) bool {
			return strings.HasSuffix(l, ".tar.gz") && !strings.HasPrefix(l, "cudart-") &&
				strings.Contains(l, "-bin-ubuntu-"+archTok+".tar.gz")
		}); ok {
			options = append(options, dto.EngineInstallOption{
				ID:          "linux-cpu",
				Label:       fmt.Sprintf("CPU Only — Linux %s", archTok),
				Description: "Standard Linux CPU build (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(a.Size),
				Recommended: len(options) == 0,
				AssetNames:  []string{a.Name},
				AssetURLs:   []string{a.BrowserDownloadURL},
			})
		}
		if cuda, ok := findAsset(func(l string, _ githubReleaseAsset) bool {
			return strings.HasSuffix(l, ".tar.gz") && !strings.HasPrefix(l, "cudart-") &&
				strings.Contains(l, "-bin-ubuntu-cuda-") && strings.HasSuffix(l, "-"+archTok+".tar.gz")
		}); ok {
			names := []string{cuda.Name}
			urls := []string{cuda.BrowserDownloadURL}
			totalSize := cuda.Size
			if cudart, hasRT := findAsset(func(l string, _ githubReleaseAsset) bool {
				return strings.HasPrefix(l, "cudart-llama-") && strings.Contains(l, "-ubuntu-cuda-") &&
					strings.HasSuffix(l, "-"+archTok+".tar.gz")
			}); hasRT {
				names = append(names, cudart.Name)
				urls = append(urls, cudart.BrowserDownloadURL)
				totalSize += cudart.Size
			}
			options = append(options, dto.EngineInstallOption{
				ID:          "linux-cuda",
				Label:       fmt.Sprintf("NVIDIA CUDA — Linux %s", archTok),
				Description: "NVIDIA GPU acceleration (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(totalSize),
				AssetNames:  names,
				AssetURLs:   urls,
			})
		}

	case "darwin":
		if a, ok := findAsset(func(l string, _ githubReleaseAsset) bool {
			return strings.HasSuffix(l, ".tar.gz") &&
				strings.Contains(l, "macos-"+archTok) && !strings.Contains(l, "xcframework")
		}); ok {
			options = append(options, dto.EngineInstallOption{
				ID:          "darwin-metal",
				Label:       fmt.Sprintf("macOS (%s)", archTok),
				Description: "Official macOS build with Metal support (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(a.Size),
				Recommended: true,
				AssetNames:  []string{a.Name},
				AssetURLs:   []string{a.BrowserDownloadURL},
			})
		}
	}

	return options
}

func matchWhisperOptions(release *githubReleasePayload, goos, goarch string) []dto.EngineInstallOption {
	if goos == "windows" {
		if release == nil {
			return nil
		}
		tagLabel := strings.TrimSpace(release.TagName)
		findAsset := func(pred func(lower string) bool) (githubReleaseAsset, bool) {
			for _, a := range release.Assets {
				if pred(strings.ToLower(a.Name)) {
					return a, true
				}
			}
			return githubReleaseAsset{}, false
		}

		archToken := "x64"
		if strings.EqualFold(goarch, "arm64") {
			archToken = "arm64"
		}

		var options []dto.EngineInstallOption
		if a, ok := findAsset(func(l string) bool {
			return l == fmt.Sprintf("whisper-bin-%s.zip", archToken)
		}); ok {
			options = append(options, dto.EngineInstallOption{
				ID:          "win-cpu",
				Label:       fmt.Sprintf("CPU — Windows %s", archToken),
				Description: "Official whisper.cpp release (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(a.Size),
				Recommended: true,
				AssetNames:  []string{a.Name},
				AssetURLs:   []string{a.BrowserDownloadURL},
			})
		}
		if a, ok := findAsset(func(l string) bool {
			return l == fmt.Sprintf("whisper-blas-bin-%s.zip", archToken)
		}); ok {
			options = append(options, dto.EngineInstallOption{
				ID:          "win-blas",
				Label:       fmt.Sprintf("OpenBLAS (CPU Accelerated) — Windows %s", archToken),
				Description: "Faster CPU inference via OpenBLAS (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(a.Size),
				AssetNames:  []string{a.Name},
				AssetURLs:   []string{a.BrowserDownloadURL},
			})
		}
		if a, ok := findAsset(func(l string) bool {
			return strings.HasSuffix(l, ".zip") && strings.Contains(l, archToken) &&
				(strings.Contains(l, "cublas") || strings.Contains(l, "cuda"))
		}); ok {
			options = append(options, dto.EngineInstallOption{
				ID:          "win-cuda",
				Label:       fmt.Sprintf("NVIDIA CUDA — Windows %s", archToken),
				Description: "GPU accelerated Whisper (" + tagLabel + ")",
				SizeLabel:   formatBytesMB(a.Size),
				AssetNames:  []string{a.Name},
				AssetURLs:   []string{a.BrowserDownloadURL},
			})
		}
		return options
	}

	if goos == "linux" && goarch == "amd64" {
		return []dto.EngineInstallOption{
			{
				ID:          "linux-cpu",
				Label:       "CPU — Linux x64",
				Description: "Prebuilt Familia engine pack (engines-latest)",
				Recommended: true,
				AssetNames:  []string{"whisper-linux-amd64-cpu.tar.gz"},
				AssetURLs:   []string{familiaEnginesBaseURL + "/whisper-linux-amd64-cpu.tar.gz"},
			},
			{
				ID:          "linux-vulkan",
				Label:       "GPU (Vulkan) — Linux x64",
				Description: "Vulkan accelerated whisper-server (engines-latest)",
				AssetNames:  []string{"whisper-linux-amd64-vulkan.tar.gz"},
				AssetURLs:   []string{familiaEnginesBaseURL + "/whisper-linux-amd64-vulkan.tar.gz"},
			},
		}
	}

	if goos == "darwin" && (goarch == "arm64" || goarch == "amd64") {
		archLabel := "Apple Silicon (arm64)"
		if goarch == "amd64" {
			archLabel = "Intel (x86_64)"
		}
		file := fmt.Sprintf("whisper-macos-%s.tar.gz", goarch)
		return []dto.EngineInstallOption{
			{
				ID:          "darwin-" + goarch,
				Label:       "macOS " + archLabel + " (Metal)",
				Description: "Prebuilt Familia engine pack (engines-latest)",
				Recommended: true,
				AssetNames:  []string{file},
				AssetURLs:   []string{familiaEnginesBaseURL + "/" + file},
			},
		}
	}

	return nil
}

func matchPiperOptions(goos, goarch string) []dto.EngineInstallOption {
	switch {
	case goos == "windows" && goarch == "amd64":
		return []dto.EngineInstallOption{{
			ID:          "windows-amd64",
			Label:       "Piper TTS — Windows x64",
			Description: "Prebuilt piper1-gpl runtime (GPL-3.0, engines-latest)",
			Recommended: true,
			AssetNames:  []string{"piper-windows-amd64.zip"},
			AssetURLs:   []string{familiaEnginesBaseURL + "/piper-windows-amd64.zip"},
		}}
	case goos == "linux" && goarch == "amd64":
		return []dto.EngineInstallOption{{
			ID:          "linux-amd64",
			Label:       "Piper TTS — Linux x64",
			Description: "Prebuilt piper1-gpl runtime (GPL-3.0, engines-latest)",
			Recommended: true,
			AssetNames:  []string{"piper-linux-amd64.tar.gz"},
			AssetURLs:   []string{familiaEnginesBaseURL + "/piper-linux-amd64.tar.gz"},
		}}
	case goos == "darwin" && (goarch == "arm64" || goarch == "amd64"):
		archLabel := "Apple Silicon (arm64)"
		if goarch == "amd64" {
			archLabel = "Intel (x86_64)"
		}
		file := fmt.Sprintf("piper-macos-%s.tar.gz", goarch)
		return []dto.EngineInstallOption{{
			ID:          "darwin-" + goarch,
			Label:       "Piper TTS — macOS " + archLabel,
			Description: "Prebuilt piper1-gpl runtime (GPL-3.0, engines-latest)",
			Recommended: true,
			AssetNames:  []string{file},
			AssetURLs:   []string{familiaEnginesBaseURL + "/" + file},
		}}
	default:
		return nil
	}
}

func findEngineOptionByID(options []dto.EngineInstallOption, optionID string) (dto.EngineInstallOption, bool) {
	trimmed := strings.TrimSpace(optionID)
	for _, opt := range options {
		if strings.EqualFold(opt.ID, trimmed) {
			return opt, true
		}
	}
	return dto.EngineInstallOption{}, false
}

func emitEngineDownloadProgress(p dto.EngineDownloadProgress) {
	if internal.AppCtx != nil {
		wailsRuntime.EventsEmit(internal.AppCtx, "engine_download_progress", p)
	}
}

func safeDestPath(root, entryName string) (string, error) {
	cleanRel := filepath.Clean(strings.TrimLeft(entryName, `/\`))
	if cleanRel == "" || cleanRel == "." {
		return "", nil
	}
	target := filepath.Join(root, cleanRel)
	rel, err := filepath.Rel(root, target)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) || filepath.IsAbs(rel) {
		return "", fmt.Errorf("archive entry escapes destination directory: %q", entryName)
	}
	return target, nil
}

func extractZipArchive(archivePath, destDir string) error {
	zr, err := zip.OpenReader(archivePath)
	if err != nil {
		return fmt.Errorf("failed opening zip archive: %w", err)
	}
	defer func() { _ = zr.Close() }()

	for _, f := range zr.File {
		target, err := safeDestPath(destDir, f.Name)
		if err != nil {
			return err
		}
		if target == "" {
			continue
		}

		mode := f.Mode()
		if f.FileInfo().IsDir() {
			if err := os.MkdirAll(target, 0755); err != nil {
				return err
			}
			continue
		}

		if err := os.MkdirAll(filepath.Dir(target), 0755); err != nil {
			return err
		}

		if mode&os.ModeSymlink != 0 {
			rc, err := f.Open()
			if err != nil {
				return err
			}
			linkBytes, _ := io.ReadAll(io.LimitReader(rc, 4096))
			_ = rc.Close()
			_ = os.Remove(target)
			if err := os.Symlink(string(linkBytes), target); err != nil {
				return err
			}
			continue
		}

		rc, err := f.Open()
		if err != nil {
			return err
		}
		perm := mode.Perm()
		if perm == 0 {
			perm = 0644
		}
		out, err := os.OpenFile(target, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, perm)
		if err != nil {
			_ = rc.Close()
			return err
		}
		if _, err := io.Copy(out, rc); err != nil {
			_ = out.Close()
			_ = rc.Close()
			return err
		}
		_ = rc.Close()
		if err := out.Close(); err != nil {
			return err
		}
	}
	return nil
}

func extractTarGzArchive(archivePath, destDir string) error {
	f, err := os.Open(archivePath)
	if err != nil {
		return fmt.Errorf("failed opening tar.gz archive: %w", err)
	}
	defer func() { _ = f.Close() }()

	gzr, err := gzip.NewReader(f)
	if err != nil {
		return fmt.Errorf("failed reading gzip stream: %w", err)
	}
	defer func() { _ = gzr.Close() }()

	tr := tar.NewReader(gzr)
	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return fmt.Errorf("failed reading tar entry: %w", err)
		}

		target, err := safeDestPath(destDir, hdr.Name)
		if err != nil {
			return err
		}
		if target == "" {
			continue
		}

		switch hdr.Typeflag {
		case tar.TypeDir:
			if err := os.MkdirAll(target, 0755); err != nil {
				return err
			}
		case tar.TypeSymlink:
			if err := os.MkdirAll(filepath.Dir(target), 0755); err != nil {
				return err
			}
			_ = os.Remove(target)
			if err := os.Symlink(hdr.Linkname, target); err != nil {
				return err
			}
		case tar.TypeReg, tar.TypeRegA:
			if err := os.MkdirAll(filepath.Dir(target), 0755); err != nil {
				return err
			}
			perm := os.FileMode(hdr.Mode).Perm()
			if perm == 0 {
				perm = 0644
			}
			if runtime.GOOS != "windows" && (perm&0111 != 0 || !strings.Contains(filepath.Base(target), ".")) {
				perm |= 0755
			}
			out, err := os.OpenFile(target, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, perm)
			if err != nil {
				return err
			}
			if _, err := io.Copy(out, tr); err != nil {
				_ = out.Close()
				return err
			}
			if err := out.Close(); err != nil {
				return err
			}
		}
	}
	return nil
}

func extractArchive(archivePath, destDir string) error {
	lower := strings.ToLower(archivePath)
	if strings.HasSuffix(lower, ".zip") {
		return extractZipArchive(archivePath, destDir)
	}
	if strings.HasSuffix(lower, ".tar.gz") || strings.HasSuffix(lower, ".tgz") {
		return extractTarGzArchive(archivePath, destDir)
	}
	return fmt.Errorf("unsupported archive format: %s", filepath.Base(archivePath))
}

func installEngineOption(client *http.Client, engineName string, opt dto.EngineInstallOption, destDir string) error {
	if len(opt.AssetURLs) == 0 {
		return fmt.Errorf("no download URLs found for option %q", opt.ID)
	}
	if client == nil {
		client = &http.Client{Timeout: 30 * time.Minute}
	}

	stagingDir := destDir + ".staging"
	_ = os.RemoveAll(stagingDir)
	if err := os.MkdirAll(stagingDir, 0755); err != nil {
		return fmt.Errorf("failed creating staging directory: %w", err)
	}
	defer func() { _ = os.RemoveAll(stagingDir) }()

	tmpDownloads, err := os.MkdirTemp("", "familia-engine-dl-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.RemoveAll(tmpDownloads) }()

	totalParts := len(opt.AssetURLs)
	for idx, rawURL := range opt.AssetURLs {
		assetName := fmt.Sprintf("part-%d.zip", idx)
		if idx < len(opt.AssetNames) && strings.TrimSpace(opt.AssetNames[idx]) != "" {
			assetName = filepath.Base(opt.AssetNames[idx])
		}
		archivePath := filepath.Join(tmpDownloads, assetName)

		emitEngineDownloadProgress(dto.EngineDownloadProgress{
			Engine:   engineName,
			OptionID: opt.ID,
			Stage:    "downloading",
			Progress: (idx * 85) / totalParts,
			Message:  fmt.Sprintf("Downloading %s (%d/%d)...", assetName, idx+1, totalParts),
		})

		if _, err := downloadFileWithProgress(client, rawURL, archivePath, func(pct int) {
			overall := ((idx * 100) + pct) * 85 / (totalParts * 100)
			emitEngineDownloadProgress(dto.EngineDownloadProgress{
				Engine:   engineName,
				OptionID: opt.ID,
				Stage:    "downloading",
				Progress: overall,
				Message:  fmt.Sprintf("Downloading %s... %d%%", assetName, pct),
			})
		}); err != nil {
			emitEngineDownloadProgress(dto.EngineDownloadProgress{
				Engine:   engineName,
				OptionID: opt.ID,
				Stage:    "error",
				Progress: 0,
				Message:  err.Error(),
			})
			return fmt.Errorf("failed downloading %s: %w", assetName, err)
		}

		emitEngineDownloadProgress(dto.EngineDownloadProgress{
			Engine:   engineName,
			OptionID: opt.ID,
			Stage:    "extracting",
			Progress: 88 + (idx*10)/totalParts,
			Message:  fmt.Sprintf("Extracting %s...", assetName),
		})
		if err := extractArchive(archivePath, stagingDir); err != nil {
			emitEngineDownloadProgress(dto.EngineDownloadProgress{
				Engine:   engineName,
				OptionID: opt.ID,
				Stage:    "error",
				Progress: 0,
				Message:  err.Error(),
			})
			return err
		}
	}

	// Preserve any user-downloaded models/ directory if replacing an existing engine install.
	existingModels := filepath.Join(destDir, "models")
	stagedModels := filepath.Join(stagingDir, "models")
	if info, statErr := os.Stat(existingModels); statErr == nil && info.IsDir() {
		if _, stagedErr := os.Stat(stagedModels); os.IsNotExist(stagedErr) {
			_ = os.Rename(existingModels, stagedModels)
		}
	}

	_ = os.RemoveAll(destDir)
	if err := os.MkdirAll(filepath.Dir(destDir), 0755); err != nil {
		return err
	}
	if err := os.Rename(stagingDir, destDir); err != nil {
		return fmt.Errorf("failed moving extracted engine into %s: %w", destDir, err)
	}

	emitEngineDownloadProgress(dto.EngineDownloadProgress{
		Engine:   engineName,
		OptionID: opt.ID,
		Stage:    "done",
		Progress: 100,
		Message:  "Engine installed & verified",
	})
	return nil
}
