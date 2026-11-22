package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	internalSkills "Familia/internal/skills"
	_ "Familia/internal/skills/familia-network"
	_ "Familia/internal/skills/memory-management"
	_ "Familia/internal/skills/document-creation"
	_ "Familia/internal/skills/workspace-management"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"log"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// Review Note: Definitely need some refactoring, too long (~1000 lines)

// SkillMeta describes a capability folder from either embedded internal skills or external skills/.
type SkillMeta struct {
	FolderName     string   `json:"folderName"`
	Name           string   `json:"name"`
	Description    string   `json:"description"`
	Origin         string   `json:"origin"` // "internal" or "external"
	Enabled        bool     `json:"enabled"`
	Kind           string   `json:"kind"` // "built-in", "script", "mixed", "guide", or "conflict"
	ConflictError  string   `json:"conflictError,omitempty"`
	CompiledTools  []string `json:"compiledTools"`
	ScriptFiles    []string `json:"scriptFiles"`
	Files          []string `json:"files"`
	TimeoutSeconds int      `json:"timeoutSeconds"`
	SkillMDPath    string   `json:"skillMdPath"`
	Body           string   `json:"body"`
	RawContent     string   `json:"rawContent"`
}

// CatalogReadResult returns content read from either embedded internal skills or external skills/.
type CatalogReadResult struct {
	Content     string
	SkillFolder string
	IsSkillMD   bool
	Found       bool
}

// CatalogExecResult captures tool/script execution plus owning skill for sentSkills tracking.
type CatalogExecResult struct {
	Output      string
	SkillFolder string
	IsError     bool
}

// ScriptStructuredOutput matches optional JSON stdout envelopes from external scripts.
type ScriptStructuredOutput struct {
	Message string `json:"message"`
	File    *struct {
		FileName string `json:"fileName"`
		FilePath string `json:"filePath"`
	} `json:"file,omitempty"`
}

// SkillService merges embedded internal skills and external disk skills/ into one logical catalog
// while keeping their storage separate and blocking external names that collide with built-ins.
type SkillService struct {
	skillsDir         string
	mu                sync.RWMutex
	skills            []SkillMeta
	compiledToolOwner map[string]string // toolName -> owning internal skill folder
}

var (
	defaultSkillServiceMu sync.Mutex
	defaultSkillService   *SkillService
)

func resolveSkillsDir() string {
	if info, err := os.Stat("ext_skills"); err == nil && info.IsDir() {
		abs, _ := filepath.Abs("ext_skills")
		return abs
	}
	if exePath, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exePath)
		for _, candidate := range []string{
			filepath.Join(exeDir, "ext_skills"),
			filepath.Join(exeDir, "..", "..", "ext_skills"),
		} {
			if info, err := os.Stat(candidate); err == nil && info.IsDir() {
				abs, _ := filepath.Abs(candidate)
				return abs
			}
		}
	}
	_ = os.MkdirAll("ext_skills", 0755)
	abs, _ := filepath.Abs("ext_skills")
	return abs
}

// GetSkillService returns the singleton unified SkillService.
func GetSkillService() *SkillService {
	defaultSkillServiceMu.Lock()
	defer defaultSkillServiceMu.Unlock()
	if defaultSkillService == nil {
		defaultSkillService = NewSkillService(resolveSkillsDir())
	}
	return defaultSkillService
}

// NewSkillService creates a SkillService rooted at external skillsDir and loads both internal and external layers.
func NewSkillService(skillsDir string) *SkillService {
	if strings.TrimSpace(skillsDir) == "" {
		skillsDir = resolveSkillsDir()
	}
	svc := &SkillService{
		skillsDir:         skillsDir,
		compiledToolOwner: make(map[string]string),
	}
	if err := svc.Reload(); err != nil {
		log.Printf("[SkillService] Failed initial load: %v", err)
	}
	return svc
}

// SkillsDir returns the resolved absolute path of the external custom skills directory.
func (s *SkillService) SkillsDir() string {
	return s.skillsDir
}

// OpenSkillsFolder opens the external custom skills directory in the native OS file explorer.
func (s *SkillService) OpenSkillsFolder() error {
	_ = os.MkdirAll(s.skillsDir, 0755)
	return helpers.OpenFolder(s.skillsDir)
}

func isExecutableScriptExt(ext string) bool {
	switch strings.ToLower(ext) {
	case ".ps1", ".py", ".js", ".mjs", ".ts", ".sh", ".bat", ".cmd", ".exe", ".rs":
		return true
	default:
		return false
	}
}

func shouldSkipSubdir(name string) bool {
	if strings.HasPrefix(name, ".") {
		return true
	}
	switch strings.ToLower(name) {
	case "node_modules", "__pycache__", ".venv", "venv", "dist", "build":
		return true
	default:
		return false
	}
}

// normalizeSkillKey normalizes folder names so lookalikes (e.g., workspace_coding vs workspace-coding)
// cannot collide with or shadow reserved internal built-in skills.
func normalizeSkillKey(name string) string {
	r := strings.NewReplacer("-", "", "_", "", " ", "")
	return strings.ToLower(r.Replace(strings.TrimSpace(name)))
}

// scanSkillFolderFS collects SKILL.md metadata and tool/script files up to 2 levels deep inside a skill root
// (making total catalog depth 3: skills/<skill>/<sub?>/<file>).
func scanSkillFolderFS(fsys fs.FS, folderRoot string, folderName string, origin string, displayRoot string) (SkillMeta, bool) {
	skillMDRel := path.Join(folderRoot, "SKILL.md")
	if folderRoot == "." || folderRoot == "" {
		skillMDRel = "SKILL.md"
	}

	rawBytes, readErr := fs.ReadFile(fsys, skillMDRel)
	rawContent := ""
	if readErr == nil {
		rawContent = string(rawBytes)
	}

	displaySkillMD := filepath.Join(displayRoot, "SKILL.md")
	meta := parseSkillMarkdown(folderName, displaySkillMD, rawContent)
	meta.Origin = origin

	const maxRelativeDepth = 2 // file inside <skill>/ (depth 1) or <skill>/<subdir>/<file> (depth 2)
	_ = fs.WalkDir(fsys, folderRoot, func(entryPath string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return nil
		}
		if entryPath == folderRoot {
			return nil
		}
		name := d.Name()
		if strings.HasPrefix(name, ".") {
			if d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}

		rel := entryPath
		if folderRoot != "." && folderRoot != "" {
			rel = strings.TrimPrefix(entryPath, folderRoot+"/")
		}
		depth := len(strings.Split(rel, "/"))

		if d.IsDir() {
			if shouldSkipSubdir(name) || depth >= maxRelativeDepth {
				return fs.SkipDir
			}
			return nil
		}

		ext := strings.ToLower(path.Ext(name))
		if ext == ".json" || strings.HasSuffix(strings.ToLower(name), "_test.go") {
			return nil
		}

		meta.Files = append(meta.Files, rel)
		if strings.EqualFold(rel, "SKILL.md") {
			return nil
		}

		if ext == ".go" {
			stem := strings.TrimSuffix(path.Base(rel), ".go")
			if origin == "internal" && helpers.HasRegisteredTool(stem) {
				meta.CompiledTools = append(meta.CompiledTools, stem)
			} else if origin == "external" {
				// External uncompiled .go scripts run via unified polyglot runner
				meta.ScriptFiles = append(meta.ScriptFiles, rel)
			}
		} else if isExecutableScriptExt(ext) {
			meta.ScriptFiles = append(meta.ScriptFiles, rel)
		}
		return nil
	})

	if readErr != nil && len(meta.CompiledTools) == 0 && len(meta.ScriptFiles) == 0 {
		return SkillMeta{}, false
	}

	sort.Strings(meta.Files)
	sort.Strings(meta.CompiledTools)
	sort.Strings(meta.ScriptFiles)

	switch {
	case len(meta.CompiledTools) > 0 && len(meta.ScriptFiles) > 0:
		meta.Kind = "mixed"
	case len(meta.CompiledTools) > 0:
		meta.Kind = "built-in"
	case len(meta.ScriptFiles) > 0:
		meta.Kind = "script"
	default:
		meta.Kind = "guide"
	}

	return meta, true
}

// Reload loads Layer 1 (embedded internal skills) and Layer 2 (external skills/) with reserved-name collision protection.
func (s *SkillService) Reload() error {
	var loaded []SkillMeta
	reserved := make(map[string]string)
	ownerMap := make(map[string]string)

	// Layer 1: Embedded Internal Built-in Skills (always loaded from binary embed.FS)
	internalEntries, err := fs.ReadDir(internalSkills.EmbeddedFS, ".")
	if err == nil {
		for _, entry := range internalEntries {
			if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
				continue
			}
			folderName := entry.Name()
			meta, ok := scanSkillFolderFS(internalSkills.EmbeddedFS, folderName, folderName, "internal", "internal/skills/"+folderName)
			if !ok {
				continue
			}
			meta.Enabled = !internal.IsInternalSkillDisabled(folderName)
			reserved[normalizeSkillKey(folderName)] = folderName
			for _, toolName := range meta.CompiledTools {
				ownerMap[toolName] = folderName
			}
			loaded = append(loaded, meta)
		}
	} else {
		log.Printf("[SkillService] Failed reading embedded internal skills: %v", err)
	}

	// Layer 2: External Custom Skills on disk (clean user directory, never auto-seeded with built-ins)
	if mkErr := os.MkdirAll(s.skillsDir, 0755); mkErr != nil {
		return mkErr
	}
	extEntries, err := os.ReadDir(s.skillsDir)
	if err != nil {
		return err
	}

	for _, entry := range extEntries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		folderName := entry.Name()
		folderPath := filepath.Join(s.skillsDir, folderName)

		if reservedOwner, collides := reserved[normalizeSkillKey(folderName)]; collides {
			conflictMsg := fmt.Sprintf("Conflicts with reserved internal skill '%s'. Rename this folder to enable it.", reservedOwner)
			log.Printf("[SkillService] Warning: External folder %q ignored (%s)", folderName, conflictMsg)
			loaded = append(loaded, SkillMeta{
				FolderName:    folderName,
				Name:          folderName,
				Origin:        "external",
				Enabled:       false,
				Kind:          "conflict",
				ConflictError: conflictMsg,
				SkillMDPath:   filepath.Join(folderPath, "SKILL.md"),
			})
			continue
		}

		meta, ok := scanSkillFolderFS(os.DirFS(folderPath), ".", folderName, "external", folderPath)
		if !ok {
			continue
		}
		loaded = append(loaded, meta)
	}

	sort.Slice(loaded, func(i, j int) bool {
		if loaded[i].Origin != loaded[j].Origin {
			return loaded[i].Origin == "internal"
		}
		return loaded[i].FolderName < loaded[j].FolderName
	})

	s.mu.Lock()
	s.skills = loaded
	s.compiledToolOwner = ownerMap
	s.mu.Unlock()
	return nil
}

// GetSkills returns all discovered internal and external skills (including disabled or conflicted entries) for Settings UI.
func (s *SkillService) GetSkills() []SkillMeta {
	_ = s.Reload()
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]SkillMeta, len(s.skills))
	copy(out, s.skills)
	return out
}

func (s *SkillService) getEnabledSkills() []SkillMeta {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]SkillMeta, 0, len(s.skills))
	for _, sk := range s.skills {
		if sk.Enabled && sk.ConflictError == "" {
			out = append(out, sk)
		}
	}
	return out
}

func (s *SkillService) findSkillByFolder(folderName string) *SkillMeta {
	s.mu.RLock()
	defer s.mu.RUnlock()
	// Prefer non-conflicted skill (so internal always wins cleanly even if a conflicting folder exists on disk)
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

// ListCatalog lists all enabled skills (internal + external merged) or files inside one skill folder.
func (s *SkillService) ListCatalog(rawPath string) string {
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
			fmt.Fprintf(&sb, "- %s/ [%s] (%d files): %s\n", sk.FolderName, sk.Kind, len(sk.Files), sk.Description)
		}
		sb.WriteString("\nCall list_catalog(\"<folder>\") to list files inside a skill, or read_catalog(\"<folder>\") for its SKILL.md.")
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
	if !sk.Enabled || sk.ConflictError != "" {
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

// ReadCatalog reads SKILL.md or a specific .go / script / doc file from internal embed.FS or external skills/.
func (s *SkillService) ReadCatalog(rawPath string) CatalogReadResult {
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
	if !targetSkill.Enabled || targetSkill.ConflictError != "" {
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
		embeddedPath := path.Join(folder, targetFile)
		data, readErr = fs.ReadFile(internalSkills.EmbeddedFS, embeddedPath)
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

// GetSkillBody returns the markdown SOP body (without frontmatter) for a given enabled skill folder.
func (s *SkillService) GetSkillBody(folderName string) (string, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, sk := range s.skills {
		if sk.FolderName == folderName && sk.Enabled && sk.ConflictError == "" {
			return sk.Body, strings.TrimSpace(sk.Body) != ""
		}
	}
	return "", false
}

// ExecuteCatalogTool resolves and runs either a compiled internal Go tool or external polyglot script.
func (s *SkillService) ExecuteCatalogTool(nameArg string, rawArgs string) CatalogExecResult {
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
		folder := parts[0]
		sub := parts[1]
		sk := s.findSkillByFolder(folder)
		if sk == nil {
			return CatalogExecResult{
				Output:  fmt.Sprintf("Skill folder '%s' not found. Call list_catalog(\"\") to see available skills.", folder),
				IsError: true,
			}
		}
		if !sk.Enabled || sk.ConflictError != "" {
			return CatalogExecResult{
				Output:      fmt.Sprintf("Skill '%s' is currently disabled or unavailable.", sk.FolderName),
				SkillFolder: sk.FolderName,
				IsError:     true,
			}
		}

		// Compiled Go tools only belong to internal embedded skills
		toolStem := strings.TrimSuffix(path.Base(sub), ".go")
		if sk.Origin == "internal" && helpers.HasRegisteredTool(toolStem) && s.compiledToolOwner[toolStem] == sk.FolderName {
			var tc dto.ToolCall
			tc.Function.Name = toolStem
			tc.Function.Arguments = rawArgs
			out := helpers.ExecuteTool(tc)
			return CatalogExecResult{
				Output:      out,
				SkillFolder: sk.FolderName,
				IsError:     looksLikeToolError(out),
			}
		}

		// Match external script path (supports root scripts like "run.ps1" or nested "scripts/run.py")
		if sk.Origin == "external" {
			for _, sf := range sk.ScriptFiles {
				if strings.EqualFold(sf, sub) || strings.EqualFold(path.Base(sf), sub) || strings.EqualFold(strings.TrimSuffix(path.Base(sf), path.Ext(sf)), sub) {
					scriptPath := filepath.Join(s.skillsDir, sk.FolderName, filepath.FromSlash(sf))
					out, execErr := RunPolyglotScript(scriptPath, sk.FolderName+"/"+sf, sk.TimeoutSeconds, rawArgs)
					return CatalogExecResult{
						Output:      out,
						SkillFolder: sk.FolderName,
						IsError:     execErr,
					}
				}
			}
		}

		return CatalogExecResult{
			Output:      fmt.Sprintf("Tool or script '%s' not found inside %s/. Files: %s", sub, sk.FolderName, strings.Join(sk.Files, ", ")),
			SkillFolder: sk.FolderName,
			IsError:     true,
		}
	}

	// Single token: check bare compiled Go tool first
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

	// Single token: match external skill folder with script entrypoint
	if sk := s.findSkillByFolder(norm); sk != nil {
		if !sk.Enabled || sk.ConflictError != "" {
			return CatalogExecResult{
				Output:      fmt.Sprintf("Skill '%s' is currently disabled or unavailable.", sk.FolderName),
				SkillFolder: sk.FolderName,
				IsError:     true,
			}
		}
		if sk.Origin == "external" {
			if entry := pickDefaultScript(sk.ScriptFiles); entry != "" {
				scriptPath := filepath.Join(s.skillsDir, sk.FolderName, filepath.FromSlash(entry))
				out, execErr := RunPolyglotScript(scriptPath, sk.FolderName+"/"+entry, sk.TimeoutSeconds, rawArgs)
				return CatalogExecResult{
					Output:      out,
					SkillFolder: sk.FolderName,
					IsError:     execErr,
				}
			}
		}
		return CatalogExecResult{
			Output:      fmt.Sprintf("Skill '%s' is a multi-tool folder or guide. Call a specific file inside it (e.g. %s).", sk.FolderName, strings.Join(sk.Files, ", ")),
			SkillFolder: sk.FolderName,
			IsError:     true,
		}
	}

	// Fallback: unique script filename/stem across enabled external skills
	var matches []struct {
		skill SkillMeta
		file  string
	}
	for _, sk := range s.getEnabledSkills() {
		if sk.Origin != "external" {
			continue
		}
		for _, sf := range sk.ScriptFiles {
			if strings.EqualFold(sf, norm) || strings.EqualFold(path.Base(sf), norm) || strings.EqualFold(strings.TrimSuffix(path.Base(sf), path.Ext(sf)), norm) {
				matches = append(matches, struct {
					skill SkillMeta
					file  string
				}{skill: sk, file: sf})
			}
		}
	}
	if len(matches) == 1 {
		m := matches[0]
		scriptPath := filepath.Join(s.skillsDir, m.skill.FolderName, filepath.FromSlash(m.file))
		out, execErr := RunPolyglotScript(scriptPath, m.skill.FolderName+"/"+m.file, m.skill.TimeoutSeconds, rawArgs)
		return CatalogExecResult{
			Output:      out,
			SkillFolder: m.skill.FolderName,
			IsError:     execErr,
		}
	}

	return CatalogExecResult{
		Output:  fmt.Sprintf("Unknown catalog tool '%s'. Call list_catalog(\"\") to inspect available skills.", nameArg),
		IsError: true,
	}
}

// DispatchCatalogToolCall executes list_catalog, read_catalog, or call_tool while enforcing
// per-turn sentSkills deduplication so each skill's SKILL.md SOP is attached at most once per turn.
func (s *SkillService) DispatchCatalogToolCall(toolCall dto.ToolCall, sentSkills map[string]bool) (string, bool) {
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

		normArgs := normalizeRawToolArgs(raw.Arguments)
		execRes := s.ExecuteCatalogTool(raw.Name, normArgs)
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

// ToggleSkill persists enable/disable state either in Config.DisabledInternalSkills (for origin="internal")
// or inside skills/<folderName>/SKILL.md frontmatter (for origin="external").
func (s *SkillService) ToggleSkill(origin string, folderName string, enabled bool) ([]SkillMeta, error) {
	cleanFolder := filepath.Base(strings.TrimSpace(folderName))
	if cleanFolder == "" || cleanFolder == "." || cleanFolder == ".." {
		return nil, fmt.Errorf("invalid skill folder name '%s'", folderName)
	}

	if strings.EqualFold(origin, "internal") {
		if err := internal.SetInternalSkillEnabled(cleanFolder, enabled); err != nil {
			return nil, fmt.Errorf("failed saving internal skill toggle: %w", err)
		}
		return s.GetSkills(), nil
	}

	// External skill toggle: refuse if name conflicts with reserved built-in
	_ = s.Reload()
	s.mu.RLock()
	for _, sk := range s.skills {
		if sk.Origin == "external" && sk.FolderName == cleanFolder && sk.ConflictError != "" {
			s.mu.RUnlock()
			return nil, fmt.Errorf("%s", sk.ConflictError)
		}
	}
	s.mu.RUnlock()

	skillMDPath := filepath.Join(s.skillsDir, cleanFolder, "SKILL.md")
	data, err := os.ReadFile(skillMDPath)
	if err != nil {
		if os.IsNotExist(err) {
			content := fmt.Sprintf("---\nname: %s\ndescription: Custom external skill.\nenabled: %t\n---\n# %s\n", cleanFolder, enabled, cleanFolder)
			if writeErr := os.WriteFile(skillMDPath, []byte(content), 0644); writeErr != nil {
				return nil, fmt.Errorf("failed to create %s: %w", skillMDPath, writeErr)
			}
			return s.GetSkills(), nil
		}
		return nil, fmt.Errorf("failed to read %s: %w", skillMDPath, err)
	}

	updated := setFrontmatterEnabled(cleanFolder, string(data), enabled)
	if err := os.WriteFile(skillMDPath, []byte(updated), 0644); err != nil {
		return nil, fmt.Errorf("failed to update %s: %w", skillMDPath, err)
	}

	return s.GetSkills(), nil
}

// RunPolyglotScript executes an external script file across supported languages with JSON arguments
// passed via argv[1], stdin, and ARGS_JSON environment variable.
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

func parseSkillMarkdown(folderName, pathStr, raw string) SkillMeta {
	meta := SkillMeta{
		FolderName:     folderName,
		Name:           folderName,
		Enabled:        true,
		TimeoutSeconds: 20,
		SkillMDPath:    pathStr,
		RawContent:     raw,
	}

	norm := strings.ReplaceAll(raw, "\r\n", "\n")
	if !strings.HasPrefix(norm, "---\n") {
		meta.Body = strings.TrimSpace(norm)
		return meta
	}

	rest := norm[len("---\n"):]
	endIdx := strings.Index(rest, "\n---\n")
	header := ""
	if endIdx >= 0 {
		header = rest[:endIdx]
		meta.Body = strings.TrimSpace(rest[endIdx+len("\n---\n"):])
	} else if strings.HasSuffix(strings.TrimSpace(rest), "---") {
		trimIdx := strings.LastIndex(rest, "---")
		header = rest[:trimIdx]
		meta.Body = ""
	} else {
		meta.Body = strings.TrimSpace(norm)
		return meta
	}

	for _, line := range strings.Split(header, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		colonIdx := strings.Index(trimmed, ":")
		if colonIdx < 0 {
			continue
		}
		key := strings.ToLower(strings.TrimSpace(trimmed[:colonIdx]))
		val := strings.TrimSpace(trimmed[colonIdx+1:])
		val = strings.Trim(val, `"'`)

		switch key {
		case "name":
			if val != "" {
				meta.Name = val
			}
		case "description":
			meta.Description = val
		case "enabled":
			if strings.EqualFold(val, "false") || val == "0" || strings.EqualFold(val, "no") {
				meta.Enabled = false
			} else if strings.EqualFold(val, "true") || val == "1" || strings.EqualFold(val, "yes") {
				meta.Enabled = true
			}
		case "timeout", "timeout_seconds":
			if sec, err := strconv.Atoi(val); err == nil && sec > 0 {
				meta.TimeoutSeconds = min(sec, 300)
			}
		}
	}

	return meta
}

func setFrontmatterEnabled(folderName, raw string, enabled bool) string {
	norm := strings.ReplaceAll(raw, "\r\n", "\n")
	lineEnding := "\n"
	if strings.Contains(raw, "\r\n") {
		lineEnding = "\r\n"
	}

	enabledLine := fmt.Sprintf("enabled: %t", enabled)
	if !strings.HasPrefix(norm, "---\n") {
		result := fmt.Sprintf("---\nname: %s\n%s\n---\n%s", folderName, enabledLine, strings.TrimLeft(norm, "\n"))
		return strings.ReplaceAll(result, "\n", lineEnding)
	}

	rest := norm[len("---\n"):]
	endIdx := strings.Index(rest, "\n---")
	if endIdx < 0 {
		result := fmt.Sprintf("---\nname: %s\n%s\n---\n%s", folderName, enabledLine, norm)
		return strings.ReplaceAll(result, "\n", lineEnding)
	}

	header := rest[:endIdx]
	tail := rest[endIdx:]
	lines := strings.Split(header, "\n")
	replaced := false
	for i, l := range lines {
		trimmed := strings.TrimSpace(l)
		if strings.HasPrefix(strings.ToLower(trimmed), "enabled:") {
			lines[i] = enabledLine
			replaced = true
			break
		}
	}
	if !replaced {
		lines = append(lines, enabledLine)
	}

	result := "---\n" + strings.Join(lines, "\n") + tail
	return strings.ReplaceAll(result, "\n", lineEnding)
}
