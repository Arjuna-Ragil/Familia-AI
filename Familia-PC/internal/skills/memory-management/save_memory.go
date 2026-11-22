package memorymanagement

import (
	"Familia/internal/helpers"
	"encoding/json"
	"strings"
)

type SaveMemoryArgs struct {
	Title   string `json:"title"`   // Required concise title for the memory entry
	Content string `json:"content"` // Required content to persist in long-term memory
}

func init() {
	helpers.RegisterTool("save_memory", runSaveMemory)
}

func runSaveMemory(argumentsJSON string) string {
	var args SaveMemoryArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing save_memory arguments: " + err.Error()
	}
	if strings.TrimSpace(args.Title) == "" || strings.TrimSpace(args.Content) == "" {
		return "Error: both 'title' and 'content' are required for save_memory."
	}

	body, err := helpers.PostMemoryAPI("/api/memory/save", []byte(argumentsJSON))
	if err != nil {
		return err.Error()
	}
	return "Memory saved successfully: " + body
}
