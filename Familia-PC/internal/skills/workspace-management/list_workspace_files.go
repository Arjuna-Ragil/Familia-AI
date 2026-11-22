package workspacecoding

import (
	"Familia/internal/helpers"
	"Familia/internal/helpers/workspace"
	"encoding/json"
	"log"
	"strings"
)

type ListWorkspaceFilesArgs struct {
	Path          string `json:"path"`      // Relative directory path from active workspace root ("" or "." for root)
	FilePath      string `json:"file_path"` // Alias for path
	FilepathAlias string `json:"filepath"`  // Alias for path
	MaxDepth      int    `json:"max_depth"` // Max recursion depth (default 2, max 5)
}

func init() {
	helpers.RegisterTool("list_workspace_files", runListWorkspaceFiles)
}

func runListWorkspaceFiles(argumentsJSON string) string {
	var args ListWorkspaceFilesArgs
	if strings.TrimSpace(argumentsJSON) != "" {
		if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
			return "Error parsing list_workspace_files arguments: " + err.Error()
		}
	}
	target := helpers.ResolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, "")
	
	log.Printf("[list workspace] target: %s", target)

	res, err := workspace.ListFiles(target, args.MaxDepth)
	if err != nil {
		return "Error listing workspace files: " + err.Error()
	}
	return res
}
