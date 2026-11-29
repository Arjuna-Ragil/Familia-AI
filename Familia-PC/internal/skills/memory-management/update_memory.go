package memorymanagement

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/helpers/memory"
	"encoding/json"
	"strings"
)

// Note: Call core read_memory first to verify the exact existing title or path.
type UpdateMemoryArgs struct {
	Title      string `json:"title"`       // Required existing memory title, slug, or relative path
	NewContent string `json:"new_content"` // Required new content to write or append
	Mode       string `json:"mode"`        // Required: "overwrite" or "append"
}

func init() {
	helpers.RegisterTool("update_memory", runUpdateMemory)
}

func runUpdateMemory(argumentsJSON string) string {
	cfg := internal.GetConfig()
	if cfg != nil && !cfg.MemoryEnabled {
		return "Local memory is currently disabled in Settings -> General."
	}

	var args UpdateMemoryArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing update_memory arguments: " + err.Error()
	}
	if strings.TrimSpace(args.Title) == "" || strings.TrimSpace(args.NewContent) == "" {
		return "Error: 'title', 'new_content', and 'mode' ('overwrite' or 'append') are required for update_memory."
	}

	baseDir, err := memory.GetBaseDir()
	if err != nil {
		return "Error locating memory folder: " + err.Error()
	}
	relPath, err := memory.UpdateMemoryEntry(baseDir, args.Title, args.NewContent, args.Mode)
	if err != nil {
		return "Error updating memory: " + err.Error()
	}
	return "Memory updated successfully: " + relPath
}
