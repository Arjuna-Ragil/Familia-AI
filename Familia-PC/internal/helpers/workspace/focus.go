package workspace

import (
	"Familia/internal"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// focus folder selection via human-in-the-loop action

var PickFocusDirectoryFn = func() (string, error) {
	if internal.AppCtx == nil {
		return "", fmt.Errorf("app context is not ready to open folder dialog")
	}
	return wailsRuntime.OpenDirectoryDialog(internal.AppCtx, wailsRuntime.OpenDialogOptions{
		Title: "Select Focus Folder for Charlotte",
	})
}

func SelectFocusFolder(action string) (string, error) {
	normalized := strings.ToLower(strings.TrimSpace(action))
	if normalized == "" {
		normalized = "pick"
	}

	cfg := internal.GetConfig()
	if cfg == nil {
		return "", fmt.Errorf("failed to load application config")
	}

	switch normalized {
	case "reset":
		cfg.FocusFolder = ""
		if err := internal.SaveConfig(cfg); err != nil {
			return "", fmt.Errorf("failed to reset focus folder: %w", err)
		}
		if internal.AppCtx != nil {
			wailsRuntime.EventsEmit(internal.AppCtx, "focus_folder_changed", "")
		}
		homeDir, _ := EnsureHomeDir()
		return fmt.Sprintf("Successfully reset focus folder back to default workspace: %s", homeDir), nil

	case "pick":
		selected, err := PickFocusDirectoryFn()
		if err != nil {
			return "", fmt.Errorf("failed to open folder picker: %w", err)
		}
		trimmed := strings.TrimSpace(selected)
		if trimmed == "" {
			current := internal.GetFocusFolder()
			if current == "" {
				current, _ = GetHomeDir()
			}
			return fmt.Sprintf("User cancelled folder selection; active workspace remains: %s", current), nil
		}

		cleaned := filepath.Clean(trimmed)
		info, statErr := os.Stat(cleaned)
		if statErr != nil || !info.IsDir() {
			return "", fmt.Errorf("selected path '%s' is not a valid directory", cleaned)
		}

		cfg.FocusFolder = cleaned
		if err := internal.SaveConfig(cfg); err != nil {
			return "", fmt.Errorf("failed to save focus folder: %w", err)
		}
		if internal.AppCtx != nil {
			wailsRuntime.EventsEmit(internal.AppCtx, "focus_folder_changed", cleaned)
		}
		return fmt.Sprintf("Successfully set focus folder to: %s", cleaned), nil

	default:
		return "", fmt.Errorf("invalid select_focus_folder action '%s'; use 'pick' or 'reset'", action)
	}
}
