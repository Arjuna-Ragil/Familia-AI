package skill

import (
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"encoding/json"
	"fmt"
	"path"
	"path/filepath"
	"strings"
)

type CatalogExecResult struct {
	Output      string
	SkillFolder string
	IsError     bool
}

func execCompiledTool(ownerFolder, toolStem, rawArgs string) CatalogExecResult {
	var tc dto.ToolCall
	tc.Function.Name = toolStem
	tc.Function.Arguments = rawArgs
	out := helpers.ExecuteTool(tc)
	return CatalogExecResult{
		Output:      out,
		SkillFolder: ownerFolder,
		IsError:     looksLikeToolError(out),
	}
}

func (s *Service) execScript(sk SkillMeta, relScript, rawArgs string) CatalogExecResult {
	scriptPath := filepath.Join(s.skillsDir, sk.FolderName, filepath.FromSlash(relScript))
	out, execErr := RunPolyglotScript(scriptPath, sk.FolderName+"/"+relScript, sk.TimeoutSeconds, rawArgs)
	return CatalogExecResult{
		Output:      out,
		SkillFolder: sk.FolderName,
		IsError:     execErr,
	}
}

func scriptMatchesName(sf, target string) bool {
	return strings.EqualFold(sf, target) ||
		strings.EqualFold(path.Base(sf), target) ||
		strings.EqualFold(strings.TrimSuffix(path.Base(sf), path.Ext(sf)), target)
}

func (s *Service) ExecuteCatalogTool(nameArg string, rawArgs string) CatalogExecResult {
	_ = s.Reload()
	cleanName := strings.TrimSpace(nameArg)
	if cleanName == "" {
		return CatalogExecResult{Output: "Error: 'name' is required for call_tool. Call list_catalog(\"\") to inspect available skills.", IsError: true}
	}

	norm, err := cleanCatalogRelativePath(cleanName)
	if err != nil {
		return CatalogExecResult{Output: "Error: " + err.Error(), IsError: true}
	}
	if strings.TrimSpace(rawArgs) == "" {
		rawArgs = "{}"
	}

	parts := strings.SplitN(norm, "/", 2)
	if len(parts) == 2 {
		folder, sub := parts[0], parts[1]
		sk := s.findSkillByFolder(folder)
		if sk == nil {
			return CatalogExecResult{
				Output:  fmt.Sprintf("Skill folder '%s' not found. Call list_catalog(\"\") to see available skills.", folder),
				IsError: true,
			}
		}
		if !sk.isAvailable() {
			return CatalogExecResult{
				Output:      fmt.Sprintf("Skill '%s' is currently disabled or unavailable.", sk.FolderName),
				SkillFolder: sk.FolderName,
				IsError:     true,
			}
		}

		toolStem := strings.TrimSuffix(path.Base(sub), ".go")
		if sk.Origin == "internal" && helpers.HasRegisteredTool(toolStem) && s.compiledToolOwner[toolStem] == sk.FolderName {
			return execCompiledTool(sk.FolderName, toolStem, rawArgs)
		}

		if sk.Origin == "external" {
			for _, sf := range sk.ScriptFiles {
				if scriptMatchesName(sf, sub) {
					return s.execScript(*sk, sf, rawArgs)
				}
			}
		}

		return CatalogExecResult{
			Output:      fmt.Sprintf("Tool or script '%s' not found inside %s/. Files: %s", sub, sk.FolderName, strings.Join(sk.Files, ", ")),
			SkillFolder: sk.FolderName,
			IsError:     true,
		}
	}

	toolStem := strings.TrimSuffix(norm, ".go")
	if helpers.HasRegisteredTool(toolStem) {
		ownerFolder := s.compiledToolOwner[toolStem]
		if ownerFolder != "" {
			if sk := s.findSkillByFolder(ownerFolder); sk != nil && !sk.Enabled {
				return CatalogExecResult{
					Output:      fmt.Sprintf("Skill '%s' (which provides '%s') is currently disabled in Settings.", sk.FolderName, toolStem),
					SkillFolder: sk.FolderName,
					IsError:     true,
				}
			}
		}
		return execCompiledTool(ownerFolder, toolStem, rawArgs)
	}

	if sk := s.findSkillByFolder(norm); sk != nil {
		if !sk.isAvailable() {
			return CatalogExecResult{
				Output:      fmt.Sprintf("Skill '%s' is currently disabled or unavailable.", sk.FolderName),
				SkillFolder: sk.FolderName,
				IsError:     true,
			}
		}
		if sk.Origin == "external" {
			if entry := pickDefaultScript(sk.ScriptFiles); entry != "" {
				return s.execScript(*sk, entry, rawArgs)
			}
		}
		toolList := s.listRunnableTools(*sk)
		if len(toolList) > 0 {
			return CatalogExecResult{
				Output: fmt.Sprintf("Skill '%s' contains multiple tools: %s. Pass the specific tool name in 'name', e.g. call_tool({\"name\": %q, \"arguments\": {...}}).", sk.FolderName, strings.Join(toolList, ", "), toolList[0]),
				SkillFolder: sk.FolderName,
				IsError:     true,
			}
		}
		return CatalogExecResult{
			Output:      fmt.Sprintf("Skill '%s' is a multi-tool folder or guide. Call a specific file inside it (e.g. %s).", sk.FolderName, strings.Join(sk.Files, ", ")),
			SkillFolder: sk.FolderName,
			IsError:     true,
		}
	}

	var matches []struct {
		skill SkillMeta
		file  string
	}
	for _, sk := range s.getEnabledSkills() {
		if sk.Origin != "external" {
			continue
		}
		for _, sf := range sk.ScriptFiles {
			if scriptMatchesName(sf, norm) {
				matches = append(matches, struct {
					skill SkillMeta
					file  string
				}{skill: sk, file: sf})
			}
		}
	}
	if len(matches) == 1 {
		return s.execScript(matches[0].skill, matches[0].file, rawArgs)
	}

	return CatalogExecResult{
		Output:  fmt.Sprintf("Unknown catalog tool '%s'. Call list_catalog(\"\") to inspect available skills.", nameArg),
		IsError: true,
	}
}

func (s *Service) DispatchCatalogToolCall(toolCall dto.ToolCall, sentSkills map[string]bool) (string, bool) {
	if strings.TrimSpace(toolCall.Function.Name) == "" {
		return "", false
	}
	if sentSkills == nil {
		sentSkills = make(map[string]bool)
	}

	switch toolCall.Function.Name {
	case "list_catalog":
		var args struct {
			Path string `json:"path"`
		}
		if strings.TrimSpace(toolCall.Function.Arguments) != "" {
			_ = json.Unmarshal([]byte(toolCall.Function.Arguments), &args)
		}
		return s.ListCatalog(args.Path), true

	case "read_catalog":
		var args struct {
			Path  string `json:"path"`
			Skill string `json:"skill"`
			File  string `json:"file"`
		}
		if strings.TrimSpace(toolCall.Function.Arguments) != "" {
			_ = json.Unmarshal([]byte(toolCall.Function.Arguments), &args)
		}
		target := strings.TrimSpace(args.Path)
		if target == "" && strings.TrimSpace(args.Skill) != "" {
			target = strings.TrimSpace(args.Skill)
			if strings.TrimSpace(args.File) != "" {
				target += "/" + strings.TrimSpace(args.File)
			}
		}

		res := s.ReadCatalog(target)
		out := res.Content
		if res.Found && res.SkillFolder != "" {
			if res.IsSkillMD {
				sentSkills[res.SkillFolder] = true
			} else if !sentSkills[res.SkillFolder] {
				sentSkills[res.SkillFolder] = true
				if body, ok := s.GetSkillBody(res.SkillFolder); ok {
					out += fmt.Sprintf("\n\n[AUTO-ATTACHED SKILL SOP: %s]\n%s", res.SkillFolder, body)
				}
			}
		}
		return out, true

	case "call_tool":
		toolName, normalizedArgs, parseErr := s.unpackCallToolPayload(toolCall.Function.Arguments)
		if parseErr != nil {
			return "Error parsing call_tool arguments: " + parseErr.Error(), true
		}
		if strings.TrimSpace(toolName) == "" {
			out := `Error: 'name' is required at the top level of call_tool, e.g. call_tool({"name": "create_word_document", "arguments": {"filename": "doc", "content": "..."}}).`
			if hint := s.ListCatalog(""); hint != "" {
				out += "\n\n" + hint
			}
			return out, true
		}

		execRes := s.ExecuteCatalogTool(toolName, normalizedArgs)
		out := execRes.Output

		if execRes.SkillFolder != "" && !sentSkills[execRes.SkillFolder] {
			sentSkills[execRes.SkillFolder] = true
			if body, ok := s.GetSkillBody(execRes.SkillFolder); ok {
				out += fmt.Sprintf("\n\n[AUTO-ATTACHED SKILL SOP: %s]\n%s", execRes.SkillFolder, body)
			}
		} else if execRes.IsError && execRes.SkillFolder == "" {
			if hint := s.ListCatalog(""); hint != "" {
				out += "\n\n" + hint
			}
		}
		return out, true
	}

	return "", false
}

func (s *Service) isKnownCatalogTarget(candidate string) bool {
	clean := strings.TrimSpace(candidate)
	if clean == "" {
		return false
	}
	norm, err := cleanCatalogRelativePath(clean)
	if err != nil || norm == "" {
		return false
	}
	if helpers.HasRegisteredTool(strings.TrimSuffix(norm, ".go")) {
		return true
	}
	if strings.Contains(norm, "/") {
		return true
	}
	if sk := s.findSkillByFolder(norm); sk != nil {
		return true
	}
	for _, sk := range s.getEnabledSkills() {
		for _, sf := range sk.ScriptFiles {
			if scriptMatchesName(sf, norm) {
				return true
			}
		}
	}
	return false
}

// extracts top-level tool name & arguments while recovering common local-LLM nesting mistakes:
// 1) "name" placed inside "arguments" when matching a known skill/tool target
// 2) argument fields placed flat at the top level alongside "name" without an "arguments" wrapper.
func (s *Service) unpackCallToolPayload(rawJSON string) (string, string, error) {
	trimmed := strings.TrimSpace(rawJSON)
	if trimmed == "" {
		return "", "{}", nil
	}

	var topMap map[string]json.RawMessage
	if err := json.Unmarshal([]byte(trimmed), &topMap); err != nil {
		return "", "{}", err
	}

	readString := func(m map[string]json.RawMessage, keys ...string) string {
		for _, k := range keys {
			if rawVal, ok := m[k]; ok {
				var str string
				if json.Unmarshal(rawVal, &str) == nil && strings.TrimSpace(str) != "" {
					return strings.TrimSpace(str)
				}
			}
		}
		return ""
	}

	toolName := readString(topMap, "name", "tool", "tool_name", "function_name")

	var rawArgs json.RawMessage
	for _, k := range []string{"arguments", "args", "params", "parameters"} {
		if v, ok := topMap[k]; ok {
			rawArgs = v
			break
		}
	}

	normArgs := normalizeRawToolArgs(rawArgs)

	// Recover misplaced routing key inside "arguments" (e.g. {"arguments":{"name":"create_word_document","content":"..."}}).
	if toolName == "" && normArgs != "{}" {
		var innerMap map[string]json.RawMessage
		if err := json.Unmarshal([]byte(normArgs), &innerMap); err == nil && len(innerMap) > 0 {
			for _, key := range []string{"name", "tool", "tool_name", "function_name"} {
				if cand := readString(innerMap, key); s.isKnownCatalogTarget(cand) {
					toolName = cand
					delete(innerMap, key)
					if rebuilt, mErr := json.Marshal(innerMap); mErr == nil {
						normArgs = string(rebuilt)
					}
					break
				}
			}
		}
	}

	// Recover flat top-level arguments when "arguments" wrapper was omitted.
	if normArgs == "{}" {
		ignored := map[string]bool{
			"name": true, "tool": true, "tool_name": true, "function_name": true,
			"arguments": true, "args": true, "params": true, "parameters": true,
		}
		flat := make(map[string]json.RawMessage)
		for k, v := range topMap {
			if !ignored[k] {
				flat[k] = v
			}
		}
		if len(flat) > 0 {
			if rebuilt, mErr := json.Marshal(flat); mErr == nil {
				normArgs = string(rebuilt)
			}
		}
	}

	return toolName, normArgs, nil
}

func normalizeRawToolArgs(raw json.RawMessage) string {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" {
		return "{}"
	}
	if strings.HasPrefix(trimmed, `"`) {
		var unquoted string
		if err := json.Unmarshal(raw, &unquoted); err == nil {
			unquoted = strings.TrimSpace(unquoted)
			if unquoted != "" {
				return unquoted
			}
			return "{}"
		}
	}
	return trimmed
}

func pickDefaultScript(scripts []string) string {
	if len(scripts) == 0 {
		return ""
	}
	if len(scripts) == 1 {
		return scripts[0]
	}
	for _, s := range scripts {
		base := strings.ToLower(path.Base(s))
		if strings.HasPrefix(base, "run.") || strings.HasPrefix(base, "main.") {
			return s
		}
	}
	return ""
}

func looksLikeToolError(out string) bool {
	trimmed := strings.TrimSpace(strings.ToLower(out))
	return strings.HasPrefix(trimmed, "error") ||
		strings.HasPrefix(trimmed, "[tool error") ||
		strings.HasPrefix(trimmed, "[tool timeout") ||
		strings.HasPrefix(trimmed, "unknown tool")
}
