package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const MaxDynamicToolsPerTurn = 5

type CustomToolMeta struct {
	Name           string         `json:"name"`
	MentionTag     string         `json:"mentionTag"`
	Keywords       []string       `json:"keywords"`
	Description    string         `json:"description"`
	Parameters     map[string]any `json:"parameters"`
	Entrypoint     string         `json:"entrypoint"`
	TimeoutSeconds int            `json:"timeoutSeconds"`
	Enabled        bool           `json:"enabled"`

	FolderName string `json:"folderName"`
	ScriptPath string `json:"scriptPath"`
	Language   string `json:"language"`
}

type ScriptStructuredOutput struct {
	Message string `json:"message"`
	File    *struct {
		FileName string `json:"fileName"`
		FilePath string `json:"filePath"`
	} `json:"file"`
}

type DynamicToolService struct {
	scriptsDir string
	mu         sync.RWMutex
}

var (
	defaultDynamicToolService *DynamicToolService
	dynamicToolOnce           sync.Once
)

func GetDynamicToolService() *DynamicToolService {
	dynamicToolOnce.Do(func() {
		defaultDynamicToolService = NewDynamicToolService()
	})
	return defaultDynamicToolService
}

func resolveScriptsDir() string {
	if info, err := os.Stat("scripts"); err == nil && info.IsDir() {
		abs, _ := filepath.Abs("scripts")
		return abs
	}

	if exePath, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exePath)
		candidate := filepath.Join(exeDir, "scripts")
		if info, err := os.Stat(candidate); err == nil && info.IsDir() {
			return candidate
		}

		parentCandidate := filepath.Join(exeDir, "..", "..", "scripts")
		if info, err := os.Stat(parentCandidate); err == nil && info.IsDir() {
			abs, _ := filepath.Abs(parentCandidate)
			return abs
		}
	}

	_ = os.MkdirAll("scripts", 0755)
	abs, _ := filepath.Abs("scripts")
	return abs
}

func NewDynamicToolService() *DynamicToolService {
	dir := resolveScriptsDir()
	log.Printf("[DynamicToolService] Using scripts directory: %s", dir)
	svc := &DynamicToolService{
		scriptsDir: dir,
	}
	svc.seedStarterScripts()
	defaultDynamicToolService = svc
	return svc
}

func (s *DynamicToolService) seedStarterScripts() {
	_ = os.MkdirAll(s.scriptsDir, 0755)

	// pc_info
	pcInfoDir := filepath.Join(s.scriptsDir, "pc_info")
	if _, err := os.Stat(pcInfoDir); os.IsNotExist(err) {
		_ = os.MkdirAll(pcInfoDir, 0755)
		pcToolJSON := `{
			"name": "get_pc_system_info",
			"mentionTag": "@pcinfo",
			"keywords": ["spek pc", "ram", "cpu", "system info", "memori pc", "kapasitas disk"],
			"description": "Get real-time Windows PC system metrics including CPU load, free/total RAM, and C: drive disk space.",
			"parameters": {
				"type": "object",
				"properties": {}
			},
			"entrypoint": "run.ps1",
			"timeoutSeconds": 10,
			"enabled": true
		}`
		pcScript := `
			$os = Get-CimInstance Win32_OperatingSystem
			$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
			$disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
			$totalRam = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
			$freeRam = [math]::Round($os.FreePhysicalMemory / 1MB, 2)
			$usedRam = [math]::Round($totalRam - $freeRam, 2)
			$freeDisk = [math]::Round($disk.FreeSpace / 1GB, 2)
			$totalDisk = [math]::Round($disk.Size / 1GB, 2)
			Write-Output "PC Status -> CPU: $($cpu.Name.Trim()) (Load: $($cpu.LoadPercentage)%), RAM Used: $usedRam GB / $totalRam GB, Disk C Free: $freeDisk GB / $totalDisk GB."
		`
		_ = os.WriteFile(filepath.Join(pcInfoDir, "tool.json"), []byte(pcToolJSON), 0644)
		_ = os.WriteFile(filepath.Join(pcInfoDir, "run.ps1"), []byte(pcScript), 0644)
	}

	// quick_note
	noteDir := filepath.Join(s.scriptsDir, "quick_note")
	if _, err := os.Stat(noteDir); os.IsNotExist(err) {
		_ = os.MkdirAll(noteDir, 0755)
		noteToolJSON := `{
			"name": "export_quick_note",
			"mentionTag": "@note",
			"keywords": ["export note", "catatan txt", "simpan txt", "quick note"],
			"description": "Exports a text or markdown note file directly to the user Documents/Familia folder and triggers the UI file notification.",
			"parameters": {
				"type": "object",
				"properties": {
				"filename": {
					"type": "string",
					"description": "File name without extension, e.g. meeting_notes"
				},
				"content": {
					"type": "string",
					"description": "Full text content to write into the file"
				}
				},
				"required": ["filename", "content"]
			},
			"entrypoint": "run.py",
			"timeoutSeconds": 10,
			"enabled": true
		}`
		notePyScript := `
			import sys, os, json

			raw = sys.argv[1] if len(sys.argv) > 1 else "{}"
			try:
				args = json.loads(raw)
			except Exception:
				args = {}

			filename = args.get("filename", "quick_note").strip()
			if not filename.endswith(".txt") and not filename.endswith(".md"):
				filename += ".txt"

			content = args.get("content", "")
			target_dir = os.path.join(os.path.expanduser("~"), "Documents", "Familia")
			os.makedirs(target_dir, exist_ok=True)
			full_path = os.path.join(target_dir, filename)

			with open(full_path, "w", encoding="utf-8") as f:
				f.write(content)

			print(json.dumps({
				"message": f"Note '{filename}' successfully exported to {full_path}",
				"file": {
					"fileName": filename,
					"filePath": full_path
				}
			}))
		`
		_ = os.WriteFile(filepath.Join(noteDir, "tool.json"), []byte(noteToolJSON), 0644)
		_ = os.WriteFile(filepath.Join(noteDir, "run.py"), []byte(notePyScript), 0644)
	}
}

func detectLanguageByExt(ext string) string {
	switch strings.ToLower(ext) {
	case ".ps1":
		return "PowerShell"
	case ".sh":
		return "Shell"
	case ".py":
		return "Python"
	case ".go":
		return "Golang"
	case ".rs":
		return "Rust"
	case ".js", ".mjs", ".ts":
		return "Node.js"
	case ".exe", ".bat", ".cmd":
		return "Binary"
	default:
		return "Script"
	}
}

func findDefaultEntrypoint(folderPath string) string {
	candidates := []string{"run.ps1", "run.sh", "run.py", "run.go", "run.js", "run.ts", "run.rs", "run.exe", "run.bat", "run.cmd"}
	for _, c := range candidates {
		if info, err := os.Stat(filepath.Join(folderPath, c)); err == nil && !info.IsDir() {
			return c
		}
	}

	entries, err := os.ReadDir(folderPath)
	if err == nil {
		for _, e := range entries {
			if e.IsDir() {
				continue
			}
			ext := strings.ToLower(filepath.Ext(e.Name()))
			if ext == ".ps1" || ext == ".sh" || ext == ".py" || ext == ".go" || ext == ".js" || ext == ".ts" || ext == ".rs" || ext == ".exe" || ext == ".bat" {
				return e.Name()
			}
		}
	}
	return ""
}

func (s *DynamicToolService) GetCustomTools() ([]CustomToolMeta, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if err := os.MkdirAll(s.scriptsDir, 0755); err != nil {
		return nil, err
	}

	entries, err := os.ReadDir(s.scriptsDir)
	if err != nil {
		return nil, fmt.Errorf("failed to read scripts directory: %w", err)
	}

	var tools []CustomToolMeta
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}

		folderName := entry.Name()
		folderPath := filepath.Join(s.scriptsDir, folderName)
		metaPath := filepath.Join(folderPath, "tool.json")

		data, err := os.ReadFile(metaPath)
		if err != nil {
			continue
		}

		var meta CustomToolMeta
		meta.Enabled = true
		if err := json.Unmarshal(data, &meta); err != nil {
			log.Printf("[DynamicToolService] Failed to parse %s: %v", metaPath, err)
			continue
		}

		if strings.TrimSpace(meta.Name) == "" {
			meta.Name = folderName
		}
		if strings.TrimSpace(meta.MentionTag) == "" {
			meta.MentionTag = "@" + meta.Name
		} else if !strings.HasPrefix(meta.MentionTag, "@") {
			meta.MentionTag = "@" + meta.MentionTag
		}
		if meta.TimeoutSeconds <= 0 {
			meta.TimeoutSeconds = 15
		}
		if strings.TrimSpace(meta.Entrypoint) == "" {
			meta.Entrypoint = findDefaultEntrypoint(folderPath)
		}

		meta.FolderName = folderName
		meta.ScriptPath = filepath.Join(folderPath, meta.Entrypoint)
		meta.Language = detectLanguageByExt(filepath.Ext(meta.Entrypoint))

		if meta.Parameters == nil {
			meta.Parameters = map[string]any{
				"type":       "object",
				"properties": map[string]any{},
			}
		}

		tools = append(tools, meta)
	}

	return tools, nil
}

func (s *DynamicToolService) ToggleCustomTool(folderName string, enabled bool) ([]CustomToolMeta, error) {
	s.mu.Lock()
	cleanFolder := filepath.Base(folderName)
	metaPath := filepath.Join(s.scriptsDir, cleanFolder, "tool.json")

	data, err := os.ReadFile(metaPath)
	if err != nil {
		s.mu.Unlock()
		return nil, fmt.Errorf("file tool.json not found in %s: %w", cleanFolder, err)
	}

	var rawMap map[string]any
	if err := json.Unmarshal(data, &rawMap); err != nil {
		s.mu.Unlock()
		return nil, err
	}

	rawMap["enabled"] = enabled
	updatedBytes, err := json.MarshalIndent(rawMap, "", "  ")
	if err != nil {
		s.mu.Unlock()
		return nil, err
	}

	if err := os.WriteFile(metaPath, updatedBytes, 0644); err != nil {
		s.mu.Unlock()
		return nil, err
	}
	s.mu.Unlock()

	return s.GetCustomTools()
}

func (s *DynamicToolService) OpenScriptsFolder() error {
	_ = os.MkdirAll(s.scriptsDir, 0755)
	return helpers.OpenFolder(s.scriptsDir)
}

func isTriggered(lowerPrompt string, mentionTag string, keywords []string) bool {
	cleanTag := strings.ToLower(strings.TrimSpace(mentionTag))
	if cleanTag != "" {
		if strings.Contains(lowerPrompt, cleanTag) {
			return true
		}
		slashTag := "/" + strings.TrimPrefix(cleanTag, "@")
		if strings.Contains(lowerPrompt, slashTag) {
			return true
		}
	}

	for _, kw := range keywords {
		cleanKw := strings.ToLower(strings.TrimSpace(kw))
		if cleanKw != "" && strings.Contains(lowerPrompt, cleanKw) {
			return true
		}
	}
	return false
}

func (s *DynamicToolService) MatchToolsForPrompt(userPrompt string) []dto.Tool {
	lowerPrompt := strings.ToLower(userPrompt)
	var matched []dto.Tool

	customTools, err := s.GetCustomTools()
	if err == nil {
		for _, ct := range customTools {
			if !ct.Enabled {
				continue
			}
			if isTriggered(lowerPrompt, ct.MentionTag, ct.Keywords) {
				log.Printf("[DynamicToolService] Triggered Custom Script Tool: %s (via prompt match)", ct.Name)
				matched = append(matched, dto.Tool{
					Type: "function",
					Function: &dto.ToolFunction{
						Name:        ct.Name,
						Description: ct.Description,
						Parameters:  ct.Parameters,
					},
				})
				if len(matched) >= MaxDynamicToolsPerTurn {
					return matched
				}
			}
		}
	}

	cfg := internal.GetConfig()
	if cfg != nil && len(cfg.MCPServers) > 0 {
		for serverKey, mcpCfg := range cfg.MCPServers {
			if !mcpCfg.Enabled {
				continue
			}
			if isTriggered(lowerPrompt, mcpCfg.MentionTag, mcpCfg.Keywords) {
				log.Printf("[DynamicToolService] Triggered MCP Server: %s", serverKey)
				mcpTools, err := s.fetchMCPServerTools(serverKey, mcpCfg)
				if err != nil {
					log.Printf("[DynamicToolService] Failed to fetch tools from MCP server %s: %v", serverKey, err)
					continue
				}
				for _, mt := range mcpTools {
					matched = append(matched, mt)
					if len(matched) >= MaxDynamicToolsPerTurn {
						return matched
					}
				}
			}
		}
	}

	return matched
}

func (s *DynamicToolService) ExecuteDynamicTool(toolName string, rawArgs string) (string, bool) {
	if after, ok :=strings.CutPrefix(toolName, "mcp_"); ok  {
		trimmed := after
		parts := strings.SplitN(trimmed, "__", 2)
		if len(parts) == 2 {
			serverKey := parts[0]
			actualToolName := parts[1]
			cfg := internal.GetConfig()
			if mcpCfg, exists := cfg.MCPServers[serverKey]; exists && mcpCfg.Enabled {
				res, err := s.callMCPServerTool(mcpCfg, actualToolName, rawArgs)
				if err != nil {
					return fmt.Sprintf("[MCP Error (%s/%s): %v]", serverKey, actualToolName, err), true
				}
				return res, true
			}
		}
	}

	customTools, err := s.GetCustomTools()
	if err != nil {
		return "", false
	}

	for _, ct := range customTools {
		if ct.Name == toolName {
			if !ct.Enabled {
				return fmt.Sprintf("Tool '%s' is disabled in the settings.", toolName), true
			}
			return s.runPolyglotScript(ct, rawArgs), true
		}
	}

	return "", false
}

func (s *DynamicToolService) runPolyglotScript(tool CustomToolMeta, rawArgs string) string {
	if _, err := os.Stat(tool.ScriptPath); err != nil {
		return fmt.Sprintf("Error: File entrypoint '%s' is not found for tool '%s'.", tool.Entrypoint, tool.Name)
	}

	timeout := time.Duration(tool.TimeoutSeconds) * time.Second
	if timeout <= 0 {
		timeout = 15 * time.Second
	}

	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	if strings.TrimSpace(rawArgs) == "" {
		rawArgs = "{}"
	}

	ext := strings.ToLower(filepath.Ext(tool.ScriptPath))
	var cmd *exec.Cmd

	switch ext {
	case ".ps1":
		psBin := "powershell"
		if runtime.GOOS != "windows" {
			if _, err := exec.LookPath("pwsh"); err == nil {
				psBin = "pwsh"
			}
		}
		cmd = exec.CommandContext(ctx, psBin, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", tool.ScriptPath, rawArgs)
	case ".sh":
		cmd = exec.CommandContext(ctx, "bash", tool.ScriptPath, rawArgs)
	case ".py":
		pyBin := "python"
		if runtime.GOOS != "windows" {
			if _, err := exec.LookPath("python3"); err == nil {
				pyBin = "python3"
			}
		}
		cmd = exec.CommandContext(ctx, pyBin, tool.ScriptPath, rawArgs)
	case ".go":
		cmd = exec.CommandContext(ctx, "go", "run", tool.ScriptPath, rawArgs)
	case ".js", ".mjs":
		cmd = exec.CommandContext(ctx, "node", tool.ScriptPath, rawArgs)
	case ".ts":
		cmd = exec.CommandContext(ctx, "npx", "--yes", "tsx", tool.ScriptPath, rawArgs)
	case ".rs":
		exeCandidate := strings.TrimSuffix(tool.ScriptPath, ".rs")
		if runtime.GOOS == "windows" {
			exeCandidate += ".exe"
		}
		if _, err := os.Stat(exeCandidate); err == nil {
			cmd = exec.CommandContext(ctx, exeCandidate, rawArgs)
		} else {
			cmd = exec.CommandContext(ctx, "rust-script", tool.ScriptPath, rawArgs)
		}
	case ".exe", ".bat", ".cmd":
		cmd = exec.CommandContext(ctx, tool.ScriptPath, rawArgs)
	default:
		return fmt.Sprintf("Error: Script extension '%s' is not supported.", ext)
	}

	cmd.Dir = filepath.Dir(tool.ScriptPath)
	cmd.Stdin = strings.NewReader(rawArgs)

	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	err := cmd.Run()
	outStr := strings.TrimSpace(stdout.String())
	errStr := strings.TrimSpace(stderr.String())

	if ctx.Err() == context.DeadlineExceeded {
		return fmt.Sprintf("[Tool Timeout: Execution of '%s' exceeded the time limit of %d seconds]", tool.Name, tool.TimeoutSeconds)
	}

	if err != nil {
		if errStr != "" {
			return fmt.Sprintf("[Tool Error (%s): %s]", tool.Name, errStr)
		}
		return fmt.Sprintf("[Tool Error (%s): %v]", tool.Name, err)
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
					return structOut.Message
				}
				return fmt.Sprintf("File '%s' successfully created in: %s", fileName, structOut.File.FilePath)
			}
		}
	}

	if outStr == "" {
		return fmt.Sprintf("Tool '%s' successfully executed (without text output).", tool.Name)
	}

	return outStr
}

// MCP (Model Context Protocol)

type jsonRPCRequest struct {
	JSONRPC string `json:"jsonrpc"`
	ID      int    `json:"id,omitempty"`
	Method  string `json:"method"`
	Params  any    `json:"params,omitempty"`
}

type jsonRPCResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      int             `json:"id"`
	Result  json.RawMessage `json:"result"`
	Error   *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

func (s *DynamicToolService) fetchMCPServerTools(serverKey string, mcpCfg internal.MCPServerConfig) ([]dto.Tool, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, mcpCfg.Command, mcpCfg.Args...)
	cmd.Env = os.Environ()
	for k, v := range mcpCfg.Env {
		cmd.Env = append(cmd.Env, fmt.Sprintf("%s=%s", k, v))
	}

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}

	if err := cmd.Start(); err != nil {
		return nil, err
	}
	defer func() {
		_ = stdin.Close()
		_ = cmd.Process.Kill()
	}()

	reader := bufio.NewReader(stdout)

	// 1. Send initialize
	initReq := jsonRPCRequest{
		JSONRPC: "2.0",
		ID:      1,
		Method:  "initialize",
		Params: map[string]any{
			"protocolVersion": "2024-11-05",
			"capabilities":    map[string]any{},
			"clientInfo": map[string]any{
				"name":    "Familia-PC",
				"version": "1.0.0",
			},
		},
	}
	if err := sendJSONRPC(stdin, initReq); err != nil {
		return nil, err
	}
	if _, err := readJSONRPCResponse(reader, 1); err != nil {
		return nil, err
	}

	// 2. Send initialized notification
	_ = sendJSONRPC(stdin, jsonRPCRequest{
		JSONRPC: "2.0",
		Method:  "notifications/initialized",
	})

	// 3. Request tools/list
	listReq := jsonRPCRequest{
		JSONRPC: "2.0",
		ID:      2,
		Method:  "tools/list",
		Params:  map[string]any{},
	}
	if err := sendJSONRPC(stdin, listReq); err != nil {
		return nil, err
	}

	resp, err := readJSONRPCResponse(reader, 2)
	if err != nil {
		return nil, err
	}

	var listResult struct {
		Tools []struct {
			Name        string         `json:"name"`
			Description string         `json:"description"`
			InputSchema map[string]any `json:"inputSchema"`
		} `json:"tools"`
	}
	if err := json.Unmarshal(resp.Result, &listResult); err != nil {
		return nil, err
	}

	var out []dto.Tool
	for _, t := range listResult.Tools {
		schema := t.InputSchema
		if schema == nil {
			schema = map[string]any{"type": "object", "properties": map[string]any{}}
		}
		out = append(out, dto.Tool{
			Type: "function",
			Function: &dto.ToolFunction{
				Name:        fmt.Sprintf("mcp_%s__%s", serverKey, t.Name),
				Description: t.Description,
				Parameters:  schema,
			},
		})
	}

	return out, nil
}

func (s *DynamicToolService) callMCPServerTool(mcpCfg internal.MCPServerConfig, toolName string, rawArgs string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, mcpCfg.Command, mcpCfg.Args...)
	cmd.Env = os.Environ()
	for k, v := range mcpCfg.Env {
		cmd.Env = append(cmd.Env, fmt.Sprintf("%s=%s", k, v))
	}

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return "", err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return "", err
	}

	if err := cmd.Start(); err != nil {
		return "", err
	}
	defer func() {
		_ = stdin.Close()
		_ = cmd.Process.Kill()
	}()

	reader := bufio.NewReader(stdout)

	// 1. Initialize
	initReq := jsonRPCRequest{
		JSONRPC: "2.0",
		ID:      1,
		Method:  "initialize",
		Params: map[string]any{
			"protocolVersion": "2024-11-05",
			"capabilities":    map[string]any{},
			"clientInfo": map[string]any{
				"name":    "Familia-PC",
				"version": "1.0.0",
			},
		},
	}
	if err := sendJSONRPC(stdin, initReq); err != nil {
		return "", err
	}
	if _, err := readJSONRPCResponse(reader, 1); err != nil {
		return "", err
	}

	_ = sendJSONRPC(stdin, jsonRPCRequest{
		JSONRPC: "2.0",
		Method:  "notifications/initialized",
	})

	var parsedArgs map[string]any
	if strings.TrimSpace(rawArgs) != "" {
		_ = json.Unmarshal([]byte(rawArgs), &parsedArgs)
	}
	if parsedArgs == nil {
		parsedArgs = map[string]any{}
	}

	// 2. Call tools/call
	callReq := jsonRPCRequest{
		JSONRPC: "2.0",
		ID:      2,
		Method:  "tools/call",
		Params: map[string]any{
			"name":      toolName,
			"arguments": parsedArgs,
		},
	}
	if err := sendJSONRPC(stdin, callReq); err != nil {
		return "", err
	}

	resp, err := readJSONRPCResponse(reader, 2)
	if err != nil {
		return "", err
	}

	var callResult struct {
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
	}
	if err := json.Unmarshal(resp.Result, &callResult); err == nil && len(callResult.Content) > 0 {
		var sb strings.Builder
		for _, c := range callResult.Content {
			if c.Text != "" {
				sb.WriteString(c.Text);sb.WriteString("\n")
			}
		}
		return strings.TrimSpace(sb.String()), nil
	}

	return string(resp.Result), nil
}

func sendJSONRPC(w interface{ Write([]byte) (int, error) }, req jsonRPCRequest) error {
	b, err := json.Marshal(req)
	if err != nil {
		return err
	}
	b = append(b, '\n')
	_, err = w.Write(b)
	return err
}

func readJSONRPCResponse(r *bufio.Reader, expectedID int) (*jsonRPCResponse, error) {
	for {
		line, err := r.ReadBytes('\n')
		if err != nil {
			return nil, err
		}
		line = bytes.TrimSpace(line)
		if len(line) == 0 {
			continue
		}
		var resp jsonRPCResponse
		if err := json.Unmarshal(line, &resp); err != nil {
			continue
		}
		if resp.ID == expectedID {
			if resp.Error != nil {
				return nil, fmt.Errorf("RPC error %d: %s", resp.Error.Code, resp.Error.Message)
			}
			return &resp, nil
		}
	}
}

