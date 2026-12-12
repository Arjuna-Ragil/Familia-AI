package skill

import (
	"Familia/internal/dto"
	"Familia/internal/helpers"
	internalSkills "Familia/internal/skills"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path"
	"path/filepath"
	"strings"
)

// All Internal skill & tools (non essential) and External skill & tool will be combined and loaded together
// essential tools are handled in the helpers/tools.go file

type CatalogReadResult struct {
	Content     string
	SkillFolder string
	IsSkillMD   bool
	Found       bool
}

func (s *Service) getEnabledSkills() []SkillMeta {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]SkillMeta, 0, len(s.skills))
	for _, sk := range s.skills {
		if sk.isAvailable() {
			out = append(out, sk)
		}
	}
	return out
}

func (s *Service) findSkillByFolder(folderName string) *SkillMeta {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for i := range s.skills {
		if s.skills[i].FolderName == folderName && s.skills[i].ConflictError == "" {
			copyMeta := s.skills[i]
			return &copyMeta
		}
	}
	for i := range s.skills {
		if s.skills[i].FolderName == folderName {
			copyMeta := s.skills[i]
			return &copyMeta
		}
	}
	return nil
}

func cleanCatalogRelativePath(raw string) (string, error) {
	norm := strings.ReplaceAll(strings.TrimSpace(raw), "\\", "/")
	norm = strings.TrimPrefix(norm, "./")
	norm = strings.TrimPrefix(norm, "internal/skills/")
	norm = strings.TrimPrefix(norm, "ext_skills/")
	norm = strings.TrimPrefix(norm, "skills/")
	norm = strings.Trim(norm, "/")
	if norm == "" || norm == "." {
		return "", nil
	}
	for _, part := range strings.Split(norm, "/") {
		if part == ".." || part == "" {
			return "", fmt.Errorf("invalid catalog path '%s'", raw)
		}
	}
	if filepath.IsAbs(raw) {
		return "", fmt.Errorf("catalog path must be relative to the skills catalog: '%s'", raw)
	}
	return norm, nil
}

func (s *Service) listRunnableTools(sk SkillMeta) []string {
	var tools []string
	for _, f := range sk.Files {
		ext := strings.ToLower(path.Ext(f))
		stem := strings.TrimSuffix(path.Base(f), ".go")
		if sk.Origin == "internal" && ext == ".go" && helpers.HasRegisteredTool(stem) && s.compiledToolOwner[stem] == sk.FolderName {
			tools = append(tools, stem)
		} else if sk.Origin == "external" && isExecutableScriptExt(ext) {
			tools = append(tools, f)
		}
	}
	return tools
}

func (s *Service) ListCatalog(rawPath string) string {
	_ = s.Reload()
	rel, err := cleanCatalogRelativePath(rawPath)
	if err != nil {
		return "Error: " + err.Error()
	}

	enabled := s.getEnabledSkills()
	if rel == "" {
		if len(enabled) == 0 {
			return "No enabled skills available."
		}
		var sb strings.Builder
		sb.WriteString("Enabled skills:\n")
		for _, sk := range enabled {
			tools := s.listRunnableTools(sk)
			if len(tools) > 0 && len(tools) <= 6 {
				fmt.Fprintf(&sb, "- %s/ [%s] (tools: %s): %s\n", sk.FolderName, sk.Kind, strings.Join(tools, ", "), sk.Description)
			} else {
				fmt.Fprintf(&sb, "- %s/ [%s] (%d files): %s\n", sk.FolderName, sk.Kind, len(sk.Files), sk.Description)
			}
		}
		sb.WriteString("\nCall read_catalog(\"<folder>\") for parameters/SOP, or call_tool({\"name\": \"<tool_name>\", \"arguments\": {...}}) directly.")
		return sb.String()
	}

	parts := strings.SplitN(rel, "/", 2)
	folder := parts[0]
	subPrefix := ""
	if len(parts) == 2 {
		subPrefix = strings.Trim(parts[1], "/")
	}

	sk := s.findSkillByFolder(folder)
	if sk == nil {
		return fmt.Sprintf("Skill folder '%s' not found. Call list_catalog(\"\") to see available skills.", folder)
	}
	if !sk.isAvailable() {
		return fmt.Sprintf("Skill '%s' is currently disabled or unavailable.", folder)
	}

	var sb strings.Builder
	if subPrefix != "" {
		fmt.Fprintf(&sb, "Files in %s/%s/:\n", sk.FolderName, subPrefix)
	} else {
		fmt.Fprintf(&sb, "Files in %s/:\n", sk.FolderName)
	}

	matchCount := 0
	for _, f := range sk.Files {
		if subPrefix != "" && f != subPrefix && !strings.HasPrefix(f, subPrefix+"/") {
			continue
		}
		matchCount++
		kindLabel := "file"
		ext := strings.ToLower(path.Ext(f))
		stem := strings.TrimSuffix(path.Base(f), ".go")
		switch {
		case strings.EqualFold(f, "SKILL.md"):
			kindLabel = "sop"
		case sk.Origin == "internal" && ext == ".go" && helpers.HasRegisteredTool(stem):
			kindLabel = "go-tool"
		case ext == ".go" || isExecutableScriptExt(ext):
			kindLabel = "script"
		}
		fmt.Fprintf(&sb, "- %s/%s [%s]\n", sk.FolderName, f, kindLabel)
	}
	if matchCount == 0 {
		sb.WriteString("- (no matching files)\n")
	}
	sb.WriteString("\nCall read_catalog(\"<folder>/<file>\") to inspect SKILL.md or exact parameters inside a tool/script file.")
	return sb.String()
}

func (s *Service) ReadCatalog(rawPath string) CatalogReadResult {
	_ = s.Reload()
	rel, err := cleanCatalogRelativePath(rawPath)
	if err != nil {
		return CatalogReadResult{Content: "Error: " + err.Error()}
	}
	if rel == "" {
		return CatalogReadResult{Content: "Error: provide a skill folder or file path (e.g. 'skill_1' or 'skill_1/tool_1.go')."}
	}

	parts := strings.SplitN(rel, "/", 2)
	folder := parts[0]

	targetSkill := s.findSkillByFolder(folder)
	if targetSkill == nil {
		return CatalogReadResult{Content: fmt.Sprintf("Skill '%s' not found. Call list_catalog(\"\") to browse available skills.", folder)}
	}
	if !targetSkill.isAvailable() {
		return CatalogReadResult{Content: fmt.Sprintf("Skill '%s' is currently disabled or unavailable.", folder)}
	}

	targetFile := "SKILL.md"
	if len(parts) == 2 && strings.TrimSpace(parts[1]) != "" {
		targetFile = parts[1]
	}

	isSkillMD := strings.EqualFold(targetFile, "SKILL.md") || strings.EqualFold(path.Base(targetFile), "SKILL.md")
	if isSkillMD && targetFile == "SKILL.md" && strings.TrimSpace(targetSkill.RawContent) != "" {
		return CatalogReadResult{
			Content:     strings.TrimSpace(targetSkill.RawContent),
			SkillFolder: targetSkill.FolderName,
			IsSkillMD:   true,
			Found:       true,
		}
	}

	var data []byte
	var readErr error
	if targetSkill.Origin == "internal" {
		data, readErr = fs.ReadFile(internalSkills.EmbeddedFS, path.Join(folder, targetFile))
	} else {
		fullPath := filepath.Join(s.skillsDir, folder, filepath.FromSlash(targetFile))
		absFolder, _ := filepath.Abs(filepath.Join(s.skillsDir, folder))
		absTarget, _ := filepath.Abs(fullPath)
		if absTarget != absFolder && !strings.HasPrefix(strings.ToLower(absTarget), strings.ToLower(absFolder+string(os.PathSeparator))) {
			return CatalogReadResult{Content: "Error: path escapes skill folder."}
		}
		data, readErr = os.ReadFile(absTarget)
	}

	if readErr != nil {
		return CatalogReadResult{
			Content:     fmt.Sprintf("File '%s' not found inside %s/. Available files: %s", targetFile, folder, strings.Join(targetSkill.Files, ", ")),
			SkillFolder: targetSkill.FolderName,
		}
	}

	const maxReadBytes = 16 * 1024
	text := string(data)
	if len(text) > maxReadBytes {
		text = text[:maxReadBytes] + "\n... [truncated]"
	}

	return CatalogReadResult{
		Content:     text,
		SkillFolder: targetSkill.FolderName,
		IsSkillMD:   isSkillMD,
		Found:       true,
	}
}

func (s *Service) GetSkillBody(folderName string) (string, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, sk := range s.skills {
		if sk.FolderName == folderName && sk.isAvailable() {
			return sk.Body, strings.TrimSpace(sk.Body) != ""
		}
	}
	return "", false
}

// MatchToolSchemasForPrompt inspects enabled skills' frontmatter keywords and returns
// direct tool schemas for any matching compiled tools so the LLM can invoke them without
// going through list_catalog -> read_catalog -> call_tool.
func (s *Service) MatchToolSchemasForPrompt(userPrompt string) []dto.Tool {
	const maxInjectedSkillTools = 16
	lowerPrompt := strings.ToLower(strings.TrimSpace(userPrompt))
	if lowerPrompt == "" {
		return nil
	}
	_ = s.Reload()

	enabled := s.getEnabledSkills()
	var matched []dto.Tool
	seenTools := make(map[string]struct{})

	for _, sk := range enabled {
		if len(sk.Keywords) == 0 {
			continue
		}
		matchedKw := ""
		for _, kw := range sk.Keywords {
			if kw != "" && strings.Contains(lowerPrompt, kw) {
				matchedKw = kw
				break
			}
		}
		if matchedKw == "" {
			continue
		}

		addedForSkill := 0
		for _, toolName := range s.listRunnableTools(sk) {
			if _, exists := seenTools[toolName]; exists {
				continue
			}
			schema, ok := GetCompiledToolSchema(toolName)
			if !ok {
				continue
			}
			seenTools[toolName] = struct{}{}
			matched = append(matched, schema)
			addedForSkill++
			if len(matched) >= maxInjectedSkillTools {
				log.Printf("[SkillService] Keyword %q matched skill '%s' -> injected %d direct tool(s) (cap reached)", matchedKw, sk.FolderName, addedForSkill)
				return matched
			}
		}
		if addedForSkill > 0 {
			log.Printf("[SkillService] Keyword %q matched skill '%s' -> injected %d direct tool(s)", matchedKw, sk.FolderName, addedForSkill)
		}
	}
	return matched
}
