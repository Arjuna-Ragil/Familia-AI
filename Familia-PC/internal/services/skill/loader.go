package skill

import (
	"Familia/internal"
	"Familia/internal/helpers"
	internalSkills "Familia/internal/skills"
	_ "Familia/internal/skills/daily-assistant"
	_ "Familia/internal/skills/document-creation"
	_ "Familia/internal/skills/familia-network"
	_ "Familia/internal/skills/memory-management"
	_ "Familia/internal/skills/screen-pointer"
	_ "Familia/internal/skills/workspace-management"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
)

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

func normalizeSkillKey(name string) string {
	r := strings.NewReplacer("-", "", "_", "", " ", "")
	return strings.ToLower(r.Replace(strings.TrimSpace(name)))
}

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

	meta := parseSkillMarkdown(folderName, filepath.Join(displayRoot, "SKILL.md"), rawContent)
	meta.Origin = origin

	const maxRelativeDepth = 2
	_ = fs.WalkDir(fsys, folderRoot, func(entryPath string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil || entryPath == folderRoot {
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

func (s *Service) Reload() error {
	var loaded []SkillMeta
	reserved := make(map[string]string)
	ownerMap := make(map[string]string)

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
