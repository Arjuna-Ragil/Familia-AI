package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"
)

const MaxDynamicToolsPerTurn = 5

type DynamicToolService struct{}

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

func NewDynamicToolService() *DynamicToolService {
	svc := &DynamicToolService{}
	defaultDynamicToolService = svc
	return svc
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
	if after, ok := strings.CutPrefix(toolName, "mcp_"); ok {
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

	return "", false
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

	_ = sendJSONRPC(stdin, jsonRPCRequest{
		JSONRPC: "2.0",
		Method:  "notifications/initialized",
	})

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

