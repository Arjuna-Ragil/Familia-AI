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
		var raw struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		if strings.TrimSpace(toolCall.Function.Arguments) != "" {
			if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &raw); err != nil {
				return "Error parsing call_tool arguments: " + err.Error(), true
			}
		}

		execRes := s.ExecuteCatalogTool(raw.Name, normalizeRawToolArgs(raw.Arguments))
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
