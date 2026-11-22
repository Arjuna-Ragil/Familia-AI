package workspacecoding

import (
	"Familia/internal/helpers"
	"Familia/internal/helpers/workspace"
	"encoding/json"
)

type EditWorkspaceFileArgs struct {
	Path          string `json:"path"`        // Required relative path inside active workspace
	FilePath      string `json:"file_path"`   // Alias for path
	FilepathAlias string `json:"filepath"`    // Alias for path
	Filename      string `json:"filename"`    // Alias for path
	Target        string `json:"target"`      // Required exact substring/block to replace
	Replacement   string `json:"replacement"` // Replacement text (empty string deletes target)
	ReplaceAll    bool   `json:"replace_all"` // Replace all occurrences instead of requiring uniqueness (default false)
}

func init() {
	helpers.RegisterTool("edit_workspace_file", runEditWorkspaceFile)
}

func runEditWorkspaceFile(argumentsJSON string) string {
	var args EditWorkspaceFileArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing edit_workspace_file arguments: " + err.Error()
	}
	targetPath := helpers.ResolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, args.Filename)
	res, err := workspace.EditFile(targetPath, args.Target, args.Replacement, args.ReplaceAll)
	if err != nil {
		return "Error editing workspace file: " + err.Error()
	}
	return res
}
