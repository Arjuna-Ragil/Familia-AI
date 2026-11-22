package memorymanagement

import (
	"Familia/internal/helpers"
	"encoding/json"
	"strings"
)

// Note: Call core read_memory first to verify the exact existing title.
type RemoveMemoryArgs struct {
	Title string `json:"title"` // Required exact title of the memory to move to trash
}

func init() {
	helpers.RegisterTool("remove_memory", runRemoveMemory)
}

func runRemoveMemory(argumentsJSON string) string {
	var args RemoveMemoryArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing remove_memory arguments: " + err.Error()
	}
	if strings.TrimSpace(args.Title) == "" {
		return "Error: 'title' is required for remove_memory."
	}

	body, err := helpers.PostMemoryAPI("/api/memory/delete", []byte(argumentsJSON))
	if err != nil {
		return err.Error()
	}
	return "Memory removed successfully: " + body
}
