package workspacecoding

import (
	"Familia/internal/helpers"
	"encoding/json"
	"strings"
)

type MoveWorkspaceItemArgs struct {
	Items       []helpers.WorkspaceMoveItem `json:"items"`       // Preferred list of {source, destination} moves/renames
	Source      string                      `json:"source"`      // Optional single-item fallback source path
	Destination string                      `json:"destination"` // Optional single-item fallback destination path
	Overwrite   bool                        `json:"overwrite"`   // Overwrite destination if it already exists (default false)
}

func init() {
	helpers.RegisterTool("move_workspace_item", runMoveWorkspaceItem)
}

func runMoveWorkspaceItem(argumentsJSON string) string {
	var args MoveWorkspaceItemArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing move_workspace_item arguments: " + err.Error()
	}
	if len(args.Items) == 0 && (strings.TrimSpace(args.Source) != "" || strings.TrimSpace(args.Destination) != "") {
		args.Items = []helpers.WorkspaceMoveItem{{Source: args.Source, Destination: args.Destination}}
	}
	res, err := helpers.MoveWorkspaceItems(args.Items, args.Overwrite)
	if err != nil {
		return "Error moving workspace item(s): " + err.Error()
	}
	return res
}
