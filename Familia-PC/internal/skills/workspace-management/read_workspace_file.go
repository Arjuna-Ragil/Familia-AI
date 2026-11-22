package workspacecoding

import (
	"Familia/internal/helpers"
	"Familia/internal/helpers/workspace"
	"encoding/json"
)

type ReadWorkspaceFileArgs struct {
	Path          string `json:"path"`       // Required relative path from active workspace root
	FilePath      string `json:"file_path"`  // Alias for path
	FilepathAlias string `json:"filepath"`   // Alias for path
	Filename      string `json:"filename"`   // Alias for path
	StartLine     int    `json:"start_line"` // Optional 1-based start line
	EndLine       int    `json:"end_line"`   // Optional 1-based inclusive end line
}

func init() {
	helpers.RegisterTool("read_workspace_file", runReadWorkspaceFile)
}

func runReadWorkspaceFile(argumentsJSON string) string {
	var args ReadWorkspaceFileArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing read_workspace_file arguments: " + err.Error()
	}
	target := helpers.ResolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, args.Filename)
	res, err := workspace.ReadFile(target, args.StartLine, args.EndLine)
	if err != nil {
		return "Error reading workspace file: " + err.Error()
	}
	return res
}
