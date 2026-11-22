package workspace

import (
	"Familia/internal"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

const (
	defaultListMaxDepth   = 3
	maxAllowedListDepth   = 6
	maxListEntries        = 150
	defaultReadLines      = 250
	maxReadChars          = 16000
	maxReadFileBytes      = 10 * 1024 * 1024
	maxSearchFileBytes    = 2 * 1024 * 1024
	maxSearchMatches      = 30
	binaryCheckBytes      = 8192
	maxScannerTokenBytes  = 256 * 1024
	workspaceTrashDirName = ".trash"
)

// default personal workspace path (~/Documents/Familia).
// default folder will be created if it didnt exists yet

func GetHomeDir() (string, error) {
	homeDir, err := os.UserHomeDir()
	if err != nil || strings.TrimSpace(homeDir) == "" {
		homeDir = "."
	}
	return filepath.Clean(filepath.Join(homeDir, "Documents", "Familia")), nil
}

func EnsureHomeDir() (string, error) {
	dir, err := GetHomeDir()
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		return "", fmt.Errorf("failed to create home workspace directory: %w", err)
	}
	return dir, nil
}

func GetDir() (string, error) {
	if focus := internal.GetFocusFolder(); focus != "" {
		cleaned := filepath.Clean(focus)
		info, err := os.Stat(cleaned)
		if err != nil || !info.IsDir() {
			return "", fmt.Errorf("focus folder '%s' does not exist or is not a directory; ask the user to select a new folder or reset via select_focus_folder", cleaned)
		}
		return cleaned, nil
	}
	return GetHomeDir()
}

func EnsureDir() (string, error) {
	if focus := internal.GetFocusFolder(); focus != "" {
		return GetDir()
	}
	return EnsureHomeDir()
}

func ResolvePath(relativePath string) (string, error) {
	root, err := GetDir()
	if err != nil {
		return "", err
	}

	trimmed := strings.TrimSpace(relativePath)
	if trimmed == "" {
		return "", fmt.Errorf("path cannot be empty")
	}
	if filepath.IsAbs(trimmed) {
		return "", fmt.Errorf("absolute paths are not allowed inside workspace: %s", relativePath)
	}

	resolved := filepath.Clean(filepath.Join(root, trimmed))
	rel, err := filepath.Rel(root, resolved)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("path escapes workspace root: %s", relativePath)
	}
	return resolved, nil
}

func ResolveSubdir(relativePath string) (string, error) {
	root, err := EnsureDir()
	if err != nil {
		return "", err
	}
	trimmed := strings.TrimSpace(relativePath)
	if trimmed == "" || trimmed == "." || trimmed == "/" || trimmed == `\` {
		return root, nil
	}
	return ResolvePath(trimmed)
}

func DisplayRel(root, absPath, fallback string) string {
	if rel, err := filepath.Rel(root, absPath); err == nil {
		return filepath.ToSlash(rel)
	}
	return filepath.ToSlash(fallback)
}
