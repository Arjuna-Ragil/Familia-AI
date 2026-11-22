package workspacecoding

import (
	"Familia/internal/helpers"
	"Familia/internal/helpers/workspace"
	"encoding/json"
)

type SearchWorkspaceArgs struct {
	Query         string `json:"query"`     // Required case-insensitive search text
	Path          string `json:"path"`      // Optional relative subdirectory or file scope
	FilePath      string `json:"file_path"` // Alias for path
	FilepathAlias string `json:"filepath"`  // Alias for path
}

func init() {
	helpers.RegisterTool("search_workspace", runSearchWorkspace)
}

func runSearchWorkspace(argumentsJSON string) string {
	var args SearchWorkspaceArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing search_workspace arguments: " + err.Error()
	}
	scope := helpers.ResolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, "")
	res, err := workspace.Search(args.Query, scope)
	if err != nil {
		return "Error searching workspace: " + err.Error()
	}
	return res
}
