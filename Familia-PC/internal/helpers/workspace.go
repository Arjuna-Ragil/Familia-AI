package helpers

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// GetWorkspaceDir returns Charlotte's dedicated home workspace folder (~/Documents/Familia).
func GetWorkspaceDir() (string, error) {
	homeDir, err := os.UserHomeDir()
	if err != nil || strings.TrimSpace(homeDir) == "" {
		homeDir = "."
	}
	return filepath.Clean(filepath.Join(homeDir, "Documents", "Familia")), nil
}

// EnsureWorkspaceDir ensures the main workspace directory exists and returns its path.
func EnsureWorkspaceDir() (string, error) {
	dir, err := GetWorkspaceDir()
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		return "", fmt.Errorf("failed to create workspace directory: %w", err)
	}
	return dir, nil
}

// ResolveWorkspacePath resolves a relative path safely inside the workspace root,
// rejecting path traversal attempts outside the root.
func ResolveWorkspacePath(relativePath string) (string, error) {
	root, err := GetWorkspaceDir()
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
