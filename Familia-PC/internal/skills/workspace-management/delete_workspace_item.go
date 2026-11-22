package workspacecoding

import (
	"Familia/internal/helpers"
	"Familia/internal/helpers/workspace"
	"encoding/json"
	"strings"
)

type DeleteWorkspaceItemArgs struct {
	Paths []string `json:"paths"` // List of existing relative paths to soft-delete into workspace .trash
	Path  string   `json:"path"`  // Optional single-item fallback relative path
}

func init() {
	helpers.RegisterTool("delete_workspace_item", runDeleteWorkspaceItem)
}

func runDeleteWorkspaceItem(argumentsJSON string) string {
	var args DeleteWorkspaceItemArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing delete_workspace_item arguments: " + err.Error()
	}
	if len(args.Paths) == 0 && strings.TrimSpace(args.Path) != "" {
		args.Paths = []string{args.Path}
	}
	res, err := workspace.DeleteItems(args.Paths)
	if err != nil {
		return "Error deleting workspace item(s): " + err.Error()
	}
	return res
}
