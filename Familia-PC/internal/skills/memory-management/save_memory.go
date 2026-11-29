package memorymanagement

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/helpers/memory"
	"encoding/json"
	"strings"
)

type SaveMemoryArgs struct {
	Title    string `json:"title"`              // Required concise title or slug for the memory entry
	Content  string `json:"content"`            // Required markdown/text content to persist
	Category string `json:"category,omitempty"` // Optional: "topic" (default), "daily", or "profile"
}

func init() {
	helpers.RegisterTool("save_memory", runSaveMemory)
}

func runSaveMemory(argumentsJSON string) string {
	cfg := internal.GetConfig()
	if cfg != nil && !cfg.MemoryEnabled {
		return "Local memory is currently disabled in Settings -> General."
	}

	var args SaveMemoryArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing save_memory arguments: " + err.Error()
	}
	if strings.TrimSpace(args.Title) == "" || strings.TrimSpace(args.Content) == "" {
		return "Error: both 'title' and 'content' are required for save_memory."
	}

	baseDir, err := memory.GetBaseDir()
	if err != nil {
		return "Error locating memory folder: " + err.Error()
	}
	relPath, err := memory.SaveMemoryEntry(baseDir, args.Title, args.Content, args.Category)
	if err != nil {
		return "Error saving memory: " + err.Error()
	}
	return "Memory saved locally to " + relPath
}
