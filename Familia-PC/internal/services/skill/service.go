package skill

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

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

func (s *SkillMeta) isAvailable() bool {
	return s != nil && s.Enabled && s.ConflictError == ""
}

type Service struct {
	skillsDir         string
	mu                sync.RWMutex
	skills            []SkillMeta
	compiledToolOwner map[string]string
}

var (
	defaultServiceMu sync.Mutex
	defaultService   *Service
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

func GetService() *Service {
	defaultServiceMu.Lock()
	defer defaultServiceMu.Unlock()
	if defaultService == nil {
		defaultService = NewService(resolveSkillsDir())
	}
	return defaultService
}

func NewService(skillsDir string) *Service {
	if strings.TrimSpace(skillsDir) == "" {
		skillsDir = resolveSkillsDir()
	}
	svc := &Service{
		skillsDir:         skillsDir,
		compiledToolOwner: make(map[string]string),
	}
	if err := svc.Reload(); err != nil {
		log.Printf("[SkillService] Failed initial load: %v", err)
	}
	return svc
}

func (s *Service) SkillsDir() string {
	return s.skillsDir
}

func (s *Service) OpenSkillsFolder() error {
	_ = os.MkdirAll(s.skillsDir, 0755)
	return helpers.OpenFolder(s.skillsDir)
}

func (s *Service) GetSkills() []SkillMeta {
	_ = s.Reload()
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]SkillMeta, len(s.skills))
	copy(out, s.skills)
	return out
}

func (s *Service) ToggleSkill(origin string, folderName string, enabled bool) ([]SkillMeta, error) {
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
