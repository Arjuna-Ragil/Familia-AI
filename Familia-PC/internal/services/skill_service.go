package services

import (
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
)

// SkillMeta holds a parsed SKILL.md bundle (triggers, bundled tool names, and SOP body).
type SkillMeta struct {
	Name            string
	Description     string
	Mentions        []string
	Keywords        []string
	Tools           []string
	AlwaysWhenFocus bool
	Enabled         bool
	Body            string
	FolderName      string
}

// SkillTurnResolution is the per-turn set of enabled tools and injected skill SOPs.
type SkillTurnResolution struct {
	Tools          []dto.Tool
	SkillGuidance  string
	ActiveSkills   []string
	CoreToolCount  int
	TotalToolCount int
}

type SkillService struct {
	skillsDir string
	mu        sync.RWMutex
}

var (
	defaultSkillService *SkillService
	skillServiceOnce    sync.Once
)

func GetSkillService() *SkillService {
	skillServiceOnce.Do(func() {
		defaultSkillService = NewSkillService(resolveSkillsDir())
	})
	return defaultSkillService
}

func NewSkillService(skillsDir string) *SkillService {
	svc := &SkillService{skillsDir: skillsDir}
	helpers.EnsureSkillsDirectory(skillsDir)
	return svc
}

func resolveSkillsDir() string {
	if info, err := os.Stat("skills"); err == nil && info.IsDir() {
		abs, _ := filepath.Abs("skills")
		return abs
	}

	if exePath, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exePath)
		for _, rel := range []string{"skills", filepath.Join("..", "..", "skills")} {
			candidate := filepath.Join(exeDir, rel)
			if info, err := os.Stat(candidate); err == nil && info.IsDir() {
				abs, _ := filepath.Abs(candidate)
				return abs
			}
		}
	}

	_ = os.MkdirAll("skills", 0755)
	abs, _ := filepath.Abs("skills")
	return abs
}

func parseListValue(raw string) []string {
	trimmed := strings.TrimSpace(raw)
	trimmed = strings.TrimPrefix(trimmed, "[")
	trimmed = strings.TrimSuffix(trimmed, "]")
	if strings.TrimSpace(trimmed) == "" {
		return nil
	}
	parts := strings.Split(trimmed, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		item := strings.Trim(strings.TrimSpace(p), `"'`)
		if item != "" {
			out = append(out, item)
		}
	}
	return out
}

func parseSkillMarkdown(folderName, raw string) (SkillMeta, bool) {
	norm := strings.ReplaceAll(raw, "\r\n", "\n")
	meta := SkillMeta{
		Name:       folderName,
		Enabled:    true,
		FolderName: folderName,
	}

	if !strings.HasPrefix(norm, "---\n") {
		meta.Body = strings.TrimSpace(norm)
		return meta, meta.Body != ""
	}

	rest := norm[len("---\n"):]
	endIdx := strings.Index(rest, "\n---\n")
	if endIdx == -1 {
		meta.Body = strings.TrimSpace(norm)
		return meta, meta.Body != ""
	}

	frontmatter := rest[:endIdx]
	meta.Body = strings.TrimSpace(rest[endIdx+len("\n---\n"):])

	for _, line := range strings.Split(frontmatter, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		colonIdx := strings.IndexByte(trimmed, ':')
		if colonIdx <= 0 {
			continue
		}
		key := strings.ToLower(strings.TrimSpace(trimmed[:colonIdx]))
		val := strings.Trim(strings.TrimSpace(trimmed[colonIdx+1:]), `"'`)

		switch key {
		case "name":
			if val != "" {
				meta.Name = val
			}
		case "description":
			meta.Description = val
		case "mentions":
			meta.Mentions = parseListValue(trimmed[colonIdx+1:])
		case "keywords":
			meta.Keywords = parseListValue(trimmed[colonIdx+1:])
		case "tools":
			meta.Tools = parseListValue(trimmed[colonIdx+1:])
		case "always_when_focus":
			meta.AlwaysWhenFocus = strings.EqualFold(val, "true")
		case "enabled":
			meta.Enabled = !strings.EqualFold(val, "false")
		}
	}

	return meta, true
}

// GetSkills loads all skills from disk (sorted deterministically by folder name).
func (s *SkillService) GetSkills() ([]SkillMeta, error) {
	s.mu.RLock()
	skillsDir := s.skillsDir
	s.mu.RUnlock()

	entries, err := os.ReadDir(skillsDir)
	if err != nil {
		return nil, err
	}

	var skills []SkillMeta
	for _, entry := range entries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		mdPath := filepath.Join(skillsDir, entry.Name(), "SKILL.md")
		data, readErr := os.ReadFile(mdPath)
		if readErr != nil {
			continue
		}
		if skill, ok := parseSkillMarkdown(entry.Name(), string(data)); ok {
			skills = append(skills, skill)
		}
	}

	sort.Slice(skills, func(i, j int) bool {
		return skills[i].Name < skills[j].Name
	})
	return skills, nil
}

func isASCIIAlphaNum(b byte) bool {
	return (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9')
}

func containsKeywordToken(lowerPrompt, kw string) bool {
	if kw == "" || len(lowerPrompt) < len(kw) {
		return false
	}

	startsWithDot := strings.HasPrefix(kw, ".")
	offset := 0
	for {
		idx := strings.Index(lowerPrompt[offset:], kw)
		if idx == -1 {
			return false
		}
		absIdx := offset + idx
		endIdx := absIdx + len(kw)

		leftOK := absIdx == 0
		if !leftOK {
			prev := lowerPrompt[absIdx-1]
			if startsWithDot {
				// Allow filenames like "main.go" while avoiding "foo..go"
				leftOK = prev != '.'
			} else {
				leftOK = !isASCIIAlphaNum(prev)
			}
		}

		rightOK := endIdx == len(lowerPrompt) || !isASCIIAlphaNum(lowerPrompt[endIdx])
		if leftOK && rightOK {
			return true
		}
		offset = absIdx + 1
	}
}

func skillMatchesPrompt(skill SkillMeta, lowerPrompt string, focusFolder string) bool {
	if skill.AlwaysWhenFocus && strings.TrimSpace(focusFolder) != "" {
		return true
	}

	for _, tag := range skill.Mentions {
		cleanTag := strings.ToLower(strings.TrimSpace(tag))
		if cleanTag == "" {
			continue
		}
		if containsKeywordToken(lowerPrompt, cleanTag) {
			return true
		}
		slashTag := "/" + strings.TrimPrefix(cleanTag, "@")
		if containsKeywordToken(lowerPrompt, slashTag) {
			return true
		}
	}

	for _, kw := range skill.Keywords {
		cleanKw := strings.ToLower(strings.TrimSpace(kw))
		if containsKeywordToken(lowerPrompt, cleanKw) {
			return true
		}
	}
	return false
}

// ResolveTurn partitions baseTools into always-on Core Tools vs Skill-Bundled Tools,
// returning only Core Tools + matched Skill Tools and formatted SOP guidance for active skills.
func (s *SkillService) ResolveTurn(prompt string, baseTools []dto.Tool, focusFolder string) SkillTurnResolution {
	skills, err := s.GetSkills()
	if err != nil || len(skills) == 0 {
		return SkillTurnResolution{
			Tools:          baseTools,
			CoreToolCount:  len(baseTools),
			TotalToolCount: len(baseTools),
		}
	}

	// Any tool claimed by an enabled skill is held back unless at least one matching skill enables it.
	bundledTools := make(map[string]bool)
	for _, skill := range skills {
		if !skill.Enabled {
			continue
		}
		for _, toolName := range skill.Tools {
			bundledTools[strings.TrimSpace(toolName)] = true
		}
	}

	lowerPrompt := strings.ToLower(prompt)
	var matchedSkills []SkillMeta
	unlockedTools := make(map[string]bool)

	for _, skill := range skills {
		if !skill.Enabled {
			continue
		}
		if skillMatchesPrompt(skill, lowerPrompt, focusFolder) {
			matchedSkills = append(matchedSkills, skill)
			for _, toolName := range skill.Tools {
				unlockedTools[strings.TrimSpace(toolName)] = true
			}
		}
	}

	selectedTools := make([]dto.Tool, 0, len(baseTools))
	coreCount := 0
	for _, tool := range baseTools {
		if tool.Function == nil {
			continue
		}
		name := tool.Function.Name
		if !bundledTools[name] {
			selectedTools = append(selectedTools, tool)
			coreCount++
			continue
		}
		if unlockedTools[name] {
			selectedTools = append(selectedTools, tool)
		}
	}

	var activeNames []string
	var guidanceBuilder strings.Builder
	for _, skill := range matchedSkills {
		activeNames = append(activeNames, skill.Name)
		if skill.Body != "" {
			if guidanceBuilder.Len() == 0 {
				guidanceBuilder.WriteString("[ACTIVE SKILL GUIDANCE]\n")
			} else {
				guidanceBuilder.WriteByte('\n')
			}
			fmt.Fprintf(&guidanceBuilder, "## Skill: %s\n%s\n", skill.Name, skill.Body)
		}
	}

	return SkillTurnResolution{
		Tools:          selectedTools,
		SkillGuidance:  strings.TrimSpace(guidanceBuilder.String()),
		ActiveSkills:   activeNames,
		CoreToolCount:  coreCount,
		TotalToolCount: len(selectedTools),
	}
}
