package workspacecoding

import (
	"Familia/internal/helpers"
	"Familia/internal/helpers/workspace"
	"encoding/json"
)

type WriteWorkspaceFileArgs struct {
	Path          string `json:"path"`      // Required relative path inside active workspace
	FilePath      string `json:"file_path"` // Alias for path
	FilepathAlias string `json:"filepath"`  // Alias for path
	Filename      string `json:"filename"`  // Alias for path
	Content       string `json:"content"`   // Required full UTF-8 content to write
	Overwrite     bool   `json:"overwrite"` // Set true to overwrite an existing file (default false)
}

func init() {
	helpers.RegisterTool("write_workspace_file", runWriteWorkspaceFile)
}

func runWriteWorkspaceFile(argumentsJSON string) string {
	var args WriteWorkspaceFileArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing write_workspace_file arguments: " + err.Error()
	}
	target := helpers.ResolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, args.Filename)
	res, err := workspace.WriteFile(target, args.Content, args.Overwrite)
	if err != nil {
		return "Error writing workspace file: " + err.Error()
	}
	return res
}
