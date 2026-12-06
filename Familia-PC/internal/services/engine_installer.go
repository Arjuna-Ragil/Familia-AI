package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	llamaReleasesPageURL   = "https://github.com/ggml-org/llama.cpp/releases"
	whisperReleasesPageURL = "https://github.com/ggml-org/whisper.cpp/releases"
	familiaEnginesBaseURL  = "https://github.com/Arjuna-Ragil/Familia/releases/download/engines-latest"
)

func buildLlamaEngineSetup(goos, goarch string) dto.EngineSetupInfo {
	var steps []string
	switch {
	case goos == "windows" && goarch == "amd64":
		steps = []string{
			"Open Releases and pick the latest pre-release build (bXXXX):",
			"GPU (Recommended): *-bin-win-vulkan-x64.zip",
			"NVIDIA CUDA: *-bin-win-cuda-*.zip + matching cudart-*.zip",
			"CPU only: *-bin-win-cpu-x64.zip",
			"Extract the archive, then click Browse above.",
		}
	case goos == "windows" && goarch == "arm64":
		steps = []string{
			"Open Releases and pick the latest pre-release build (bXXXX):",
			"GPU (Vulkan): *-bin-win-vulkan-arm64.zip",
			"CPU only: *-bin-win-cpu-arm64.zip",
			"Extract the archive, then click Browse above.",
		}
	case goos == "linux" && goarch == "amd64":
		steps = []string{
			"Open Releases and pick the latest pre-release build (bXXXX):",
			"GPU (Vulkan): *-bin-ubuntu-vulkan-x64.tar.gz",
			"CPU only: *-bin-ubuntu-x64.tar.gz",
			"Extract the archive, then click Browse above.",
		}
	case goos == "linux" && goarch == "arm64":
		steps = []string{
			"Open Releases and pick the latest pre-release build (bXXXX):",
			"GPU (Vulkan): *-bin-ubuntu-vulkan-arm64.tar.gz",
			"CPU only: *-bin-ubuntu-arm64.tar.gz",
			"Extract the archive, then click Browse above.",
		}
	case goos == "darwin" && goarch == "arm64":
		steps = []string{
			"Open Releases and pick the latest pre-release build (bXXXX):",
			"Apple Silicon (Metal): *-bin-macos-arm64.tar.gz",
			"Extract the archive, then click Browse above.",
		}
	case goos == "darwin" && goarch == "amd64":
		steps = []string{
			"Open Releases and pick the latest pre-release build (bXXXX):",
			"Intel Mac: *-bin-macos-x64.tar.gz",
			"Extract the archive, then click Browse above.",
		}
	default:
		steps = []string{
			fmt.Sprintf("Open Releases and download the llama.cpp archive for %s/%s.", goos, goarch),
			"Extract the archive, then click Browse above.",
		}
	}

	return dto.EngineSetupInfo{
		Mode:        "manual",
		ReleasesURL: llamaReleasesPageURL,
		Steps:       steps,
	}
}

func buildWhisperEngineSetup(goos, goarch string) dto.EngineSetupInfo {
	if goos == "darwin" && (goarch == "arm64" || goarch == "amd64") {
		archLabel := "Apple Silicon (arm64)"
		if goarch == "amd64" {
			archLabel = "Intel (x86_64)"
		}
		file := fmt.Sprintf("whisper-macos-%s.tar.gz", goarch)
		return dto.EngineSetupInfo{
			Mode: "download",
			Hint: "Upstream whisper.cpp does not ship macOS binaries; Familia downloads a prebuilt Metal-enabled whisper-server for your Mac.",
			Options: []dto.EngineInstallOption{
				{
					ID:          "darwin-" + goarch,
					Label:       "whisper-server — macOS " + archLabel + " (Metal)",
					Description: "Prebuilt Familia engine pack (engines-latest)",
					Recommended: true,
					AssetNames:  []string{file},
					AssetURLs:   []string{familiaEnginesBaseURL + "/" + file},
				},
			},
		}
	}

	var steps []string
	switch {
	case goos == "windows" && goarch == "amd64":
		steps = []string{
			"Open Releases and pick the latest pre-release (bXXXX):",
			"CPU (Standard): whisper-bin-x64.zip",
			"CPU (OpenBLAS, faster): whisper-blas-bin-x64.zip",
			"NVIDIA GPU (CUDA): whisper-bin-win-cuda-*-x64.zip",
			"Extract the archive, then click Browse above.",
		}
	case goos == "windows" && goarch == "arm64":
		steps = []string{
			"Open Releases and pick the latest pre-release (bXXXX):",
			"CPU: whisper-bin-win-cpu-arm64.zip",
			"Extract the archive, then click Browse above.",
		}
	case goos == "linux" && goarch == "amd64":
		steps = []string{
			"Open Releases and pick the latest pre-release (bXXXX):",
			"CPU: whisper-bin-ubuntu-x64.tar.gz",
			"Extract the archive, then click Browse above.",
		}
	case goos == "linux" && goarch == "arm64":
		steps = []string{
			"Open Releases and pick the latest pre-release (bXXXX):",
			"CPU: whisper-bin-ubuntu-arm64.tar.gz",
			"Extract the archive, then click Browse above.",
		}
	default:
		steps = []string{
			fmt.Sprintf("Open Releases and download the whisper.cpp archive for %s/%s.", goos, goarch),
			"Extract the archive, then click Browse above.",
		}
	}

	return dto.EngineSetupInfo{
		Mode:        "manual",
		ReleasesURL: whisperReleasesPageURL,
		Steps:       steps,
	}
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

func buildPiperEngineSetup(goos, goarch string) dto.EngineSetupInfo {
	opts := matchPiperOptions(goos, goarch)
	if len(opts) == 0 {
		return dto.EngineSetupInfo{
			Mode: "manual",
			Hint: fmt.Sprintf("No prebuilt Piper binary is available for %s/%s. Build piper1-gpl manually and click Browse.", goos, goarch),
		}
	}
	return dto.EngineSetupInfo{
		Mode:    "download",
		Hint:    "Download the prebuilt Piper TTS runtime (piper1-gpl) directly into your Familia engines folder.",
		Options: opts,
	}
}

func findEngineOptionByID(options []dto.EngineInstallOption, optionID string) (dto.EngineInstallOption, bool) {
	trimmed := strings.TrimSpace(optionID)
	if trimmed == "" && len(options) > 0 {
		return options[0], true
	}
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
