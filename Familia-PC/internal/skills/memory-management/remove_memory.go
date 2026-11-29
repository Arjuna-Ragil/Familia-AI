package memorymanagement

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/helpers/memory"
	"encoding/json"
	"strings"
)

// Note: Call core read_memory first to verify the exact existing title or path.
type RemoveMemoryArgs struct {
	Title string `json:"title"` // Required existing memory title, slug, or path to move to .trash
}

func init() {
	helpers.RegisterTool("remove_memory", runRemoveMemory)
}

func runRemoveMemory(argumentsJSON string) string {
	cfg := internal.GetConfig()
	if cfg != nil && !cfg.MemoryEnabled {
		return "Local memory is currently disabled in Settings -> General."
	}

	var args RemoveMemoryArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing remove_memory arguments: " + err.Error()
	}
	if strings.TrimSpace(args.Title) == "" {
		return "Error: 'title' is required for remove_memory."
	}

	baseDir, err := memory.GetBaseDir()
	if err != nil {
		return "Error locating memory folder: " + err.Error()
	}
	relPath, err := memory.RemoveMemoryEntry(baseDir, args.Title)
	if err != nil {
		return "Error removing memory: " + err.Error()
	}
	return "Memory moved to .trash: " + relPath
}
