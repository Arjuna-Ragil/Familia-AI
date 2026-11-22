package skill

import (
	"Familia/internal"
	"Familia/internal/helpers/workspace"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type ScriptStructuredOutput struct {
	Message string `json:"message"`
	File    *struct {
		FileName string `json:"fileName"`
		FilePath string `json:"filePath"`
	} `json:"file,omitempty"`
}

func RunPolyglotScript(scriptPath string, displayName string, timeoutSeconds int, rawArgs string) (string, bool) {
	if _, err := os.Stat(scriptPath); err != nil {
		return fmt.Sprintf("Error: Script file '%s' is not found.", scriptPath), true
	}

	timeout := time.Duration(timeoutSeconds) * time.Second
	if timeout <= 0 {
		timeout = 20 * time.Second
	}

	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	if strings.TrimSpace(rawArgs) == "" {
		rawArgs = "{}"
	}

	ext := strings.ToLower(filepath.Ext(scriptPath))
	var cmd *exec.Cmd

	switch ext {
	case ".ps1":
		psBin := "powershell"
		if runtime.GOOS != "windows" {
			if _, err := exec.LookPath("pwsh"); err == nil {
				psBin = "pwsh"
			}
		}
		cmd = exec.CommandContext(ctx, psBin, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", scriptPath, rawArgs)
	case ".sh":
		cmd = exec.CommandContext(ctx, "bash", scriptPath, rawArgs)
	case ".py":
		pyBin := "python"
		if runtime.GOOS != "windows" {
			if _, err := exec.LookPath("python3"); err == nil {
				pyBin = "python3"
			}
		}
		cmd = exec.CommandContext(ctx, pyBin, scriptPath, rawArgs)
	case ".go":
		cmd = exec.CommandContext(ctx, "go", "run", scriptPath, rawArgs)
	case ".js", ".mjs":
		cmd = exec.CommandContext(ctx, "node", scriptPath, rawArgs)
	case ".ts":
		cmd = exec.CommandContext(ctx, "npx", "--yes", "tsx", scriptPath, rawArgs)
	case ".rs":
		exeCandidate := strings.TrimSuffix(scriptPath, ".rs")
		if runtime.GOOS == "windows" {
			exeCandidate += ".exe"
		}
		if _, err := os.Stat(exeCandidate); err == nil {
			cmd = exec.CommandContext(ctx, exeCandidate, rawArgs)
		} else {
			cmd = exec.CommandContext(ctx, "rust-script", scriptPath, rawArgs)
		}
	case ".exe", ".bat", ".cmd":
		cmd = exec.CommandContext(ctx, scriptPath, rawArgs)
	default:
		return fmt.Sprintf("Error: Script extension '%s' is not supported.", ext), true
	}

	cmd.Dir = filepath.Dir(scriptPath)
	cmd.Stdin = strings.NewReader(rawArgs)
	cmd.Env = append(os.Environ(), "ARGS_JSON="+rawArgs)
	if wsDir, wsErr := workspace.GetDir(); wsErr == nil && strings.TrimSpace(wsDir) != "" {
		cmd.Env = append(cmd.Env, "WORKSPACE_DIR="+wsDir)
	}

	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	err := cmd.Run()
	outStr := strings.TrimSpace(stdout.String())
	errStr := strings.TrimSpace(stderr.String())

	if ctx.Err() == context.DeadlineExceeded {
		return fmt.Sprintf("[Tool Timeout: Execution of '%s' exceeded the time limit of %d seconds]", displayName, int(timeout.Seconds())), true
	}

	if err != nil {
		if errStr != "" {
			return fmt.Sprintf("[Tool Error (%s): %s]", displayName, errStr), true
		}
		return fmt.Sprintf("[Tool Error (%s): %v]", displayName, err), true
	}

	if strings.HasPrefix(outStr, "{") && strings.HasSuffix(outStr, "}") {
		var structOut ScriptStructuredOutput
		if jsonErr := json.Unmarshal([]byte(outStr), &structOut); jsonErr == nil {
			if structOut.File != nil && structOut.File.FilePath != "" {
				fileName := structOut.File.FileName
				if fileName == "" {
					fileName = filepath.Base(structOut.File.FilePath)
				}
				if appCtx := internal.AppCtx; appCtx != nil {
					wailsRuntime.EventsEmit(appCtx, "file_created", map[string]string{
						"fileName": fileName,
						"filePath": structOut.File.FilePath,
					})
				}
				if structOut.Message != "" {
					return structOut.Message, false
				}
				return fmt.Sprintf("File '%s' successfully created in: %s", fileName, structOut.File.FilePath), false
			}
		}
	}

	if outStr == "" {
		return fmt.Sprintf("Tool '%s' successfully executed (without text output).", displayName), false
	}
	return outStr, false
}
