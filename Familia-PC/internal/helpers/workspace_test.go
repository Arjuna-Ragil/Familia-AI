package helpers

import (
	"os"
	"path/filepath"
	"testing"
)

func setTestHomeDir(t *testing.T, dir string) {
	t.Helper()
	t.Setenv("USERPROFILE", dir)
	t.Setenv("HOME", dir)
}

func TestWorkspaceDirAndEnsure(t *testing.T) {
	tmpHome := t.TempDir()
	setTestHomeDir(t, tmpHome)

	expected := filepath.Join(tmpHome, "Documents", "Familia")

	dir, err := GetWorkspaceDir()
	if err != nil {
		t.Fatalf("GetWorkspaceDir unexpected error: %v", err)
	}
	if dir != expected {
		t.Fatalf("expected %q, got %q", expected, dir)
	}

	// Ensure creates folder cleanly when missing
	ensured, err := EnsureWorkspaceDir()
	if err != nil {
		t.Fatalf("EnsureWorkspaceDir unexpected error: %v", err)
	}
	if ensured != expected {
		t.Fatalf("expected %q, got %q", expected, ensured)
	}
	info, err := os.Stat(ensured)
	if err != nil || !info.IsDir() {
		t.Fatalf("expected workspace directory to exist at %q: err=%v", ensured, err)
	}

	// Idempotent when already existing
	ensuredAgain, err := EnsureWorkspaceDir()
	if err != nil || ensuredAgain != expected {
		t.Fatalf("expected idempotent EnsureWorkspaceDir, got %q err=%v", ensuredAgain, err)
	}
}

func TestResolveWorkspacePathGuardsTraversal(t *testing.T) {
	tmpHome := t.TempDir()
	setTestHomeDir(t, tmpHome)

	validPath, err := ResolveWorkspacePath("notes/todo.md")
	if err != nil {
		t.Fatalf("expected valid subpath, got err=%v", err)
	}
	expectedValid := filepath.Join(tmpHome, "Documents", "Familia", "notes", "todo.md")
	if validPath != expectedValid {
		t.Fatalf("expected %q, got %q", expectedValid, validPath)
	}

	invalidInputs := []string{
		"",
		"   ",
		"..",
		"../secret.txt",
		"notes/../../secret.txt",
		filepath.Join(tmpHome, "outside.txt"),
	}
	for _, input := range invalidInputs {
		if got, err := ResolveWorkspacePath(input); err == nil {
			t.Errorf("expected error for invalid path %q, but resolved to %q", input, got)
		}
	}
}
