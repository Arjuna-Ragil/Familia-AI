package helpers

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

func OpenFile(filePath string) error {
	cleaned := filepath.Clean(strings.TrimSpace(filePath))
	switch runtime.GOOS {
	case "darwin":
		return exec.Command("open", cleaned).Start()
	case "linux":
		return exec.Command("xdg-open", cleaned).Start()
	default: // windows
		return exec.Command("cmd", "/c", "start", "", cleaned).Start()
	}
}

func OpenFolder(targetPath string) error {
	cleaned := filepath.Clean(strings.TrimSpace(targetPath))
	info, err := os.Stat(cleaned)
	isDir := err == nil && info.IsDir()

	switch runtime.GOOS {
	case "darwin":
		if isDir {
			return exec.Command("open", cleaned).Start()
		}
		return exec.Command("open", "-R", cleaned).Start()
	case "linux":
		dir := cleaned
		if !isDir {
			dir = filepath.Dir(cleaned)
		}
		return exec.Command("xdg-open", dir).Start()
	default: // windows
		if isDir {
			return exec.Command("explorer", cleaned).Start()
		}
		return exec.Command("explorer", "/select,", cleaned).Start()
	}
}

func LaunchApp(appPathOrName string) error {
	trimmed := strings.TrimSpace(appPathOrName)
	switch runtime.GOOS {
	case "darwin":
		if strings.HasSuffix(strings.ToLower(trimmed), ".app") || strings.Contains(trimmed, "/") {
			return exec.Command("open", trimmed).Start()
		}
		return exec.Command("open", "-a", trimmed).Start()
	case "linux":
		parts := strings.Fields(trimmed)
		if len(parts) > 0 {
			cmd := exec.Command(parts[0], parts[1:]...)
			if err := cmd.Start(); err == nil {
				return nil
			}
		}
		return exec.Command("xdg-open", trimmed).Start()
	default: // windows
		return exec.Command("cmd", "/c", "start", "", trimmed).Start()
	}
}

