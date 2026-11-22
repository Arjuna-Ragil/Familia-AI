package memorymanagement

import (
	"Familia/internal/helpers"
	"encoding/json"
	"strings"
)

// Note: Call core read_memory first to verify the exact existing title.
type UpdateMemoryArgs struct {
	Title      string `json:"title"`       // Required exact title of the existing memory
	NewContent string `json:"new_content"` // Required new content to write or append
	Mode       string `json:"mode"`        // Required: "overwrite" or "append"
}

func init() {
	helpers.RegisterTool("update_memory", runUpdateMemory)
}

func runUpdateMemory(argumentsJSON string) string {
	var args UpdateMemoryArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing update_memory arguments: " + err.Error()
	}
	if strings.TrimSpace(args.Title) == "" || strings.TrimSpace(args.NewContent) == "" {
		return "Error: 'title', 'new_content', and 'mode' ('overwrite' or 'append') are required for update_memory."
	}

	body, err := helpers.PostMemoryAPI("/api/memory/update", []byte(argumentsJSON))
	if err != nil {
		return err.Error()
	}
	return "Memory updated successfully: " + body
}
