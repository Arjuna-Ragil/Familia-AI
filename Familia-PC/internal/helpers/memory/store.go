package memory

import (
	"Familia/internal/helpers/workspace"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	MemoryDirName      = "memory"
	ProfileFileName    = "profile.md"
	TopicsDirName      = "topics"
	DailyDirName       = "daily"
	PendingDirName     = ".pending"
	TrashDirName       = ".trash"
	MaxProfileChars    = 1500
	MaxReadResultChars = 12000
	MaxRecentDailyIdx  = 5
)

var (
	memoryMu   sync.RWMutex
	nonSlugRe  = regexp.MustCompile(`[^a-z0-9]+`)
	dateSlugRe = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
)

// GetBaseDir returns the user's persistent local memory directory (~/Documents/Familia/memory).
func GetBaseDir() (string, error) {
	homeDir, err := workspace.GetHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(homeDir, MemoryDirName), nil
}

// EnsureLayout ensures root and all required subdirectories exist.
func EnsureLayout(root string) error {
	for _, sub := range []string{"", TopicsDirName, DailyDirName, PendingDirName, TrashDirName} {
		dir := root
		if sub != "" {
			dir = filepath.Join(root, sub)
		}
		if err := os.MkdirAll(dir, 0755); err != nil {
			return fmt.Errorf("failed creating memory directory %s: %w", dir, err)
		}
	}
	return nil
}

// Slugify converts a free-form title or topic into a safe lowercase hyphenated stem.
func Slugify(raw string) string {
	s := strings.TrimSpace(strings.ToLower(raw))
	s = strings.TrimSuffix(s, ".md")
	s = strings.TrimPrefix(s, "topics/")
	s = strings.TrimPrefix(s, "daily/")
	s = strings.TrimPrefix(s, "topics\\")
	s = strings.TrimPrefix(s, "daily\\")
	s = nonSlugRe.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	if s == "" {
		return "note"
	}
	return s
}

func truncateRunes(s string, maxChars int) string {
	trimmed := strings.TrimSpace(s)
	if maxChars <= 0 || utf8.RuneCountInString(trimmed) <= maxChars {
		return trimmed
	}
	runes := []rune(trimmed)
	return strings.TrimSpace(string(runes[:maxChars]))
}

func safeResolveUnder(root, relPath string) (string, error) {
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return "", err
	}
	cleaned := filepath.Clean(strings.TrimSpace(relPath))
	if cleaned == "" || cleaned == "." {
		return "", fmt.Errorf("empty memory file path")
	}
	candidate := filepath.Join(absRoot, cleaned)
	rel, err := filepath.Rel(absRoot, candidate)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) || filepath.IsAbs(rel) {
		return "", fmt.Errorf("memory path '%s' escapes memory directory", relPath)
	}
	return candidate, nil
}

// ReadProfile returns the contents of profile.md capped cleanly to MaxProfileChars.
func ReadProfile(root string) string {
	memoryMu.RLock()
	defer memoryMu.RUnlock()

	data, err := os.ReadFile(filepath.Join(root, ProfileFileName))
	if err != nil {
		return ""
	}
	return truncateRunes(string(data), MaxProfileChars)
}

// WriteProfile overwrites profile.md with concise learned communication preferences.
func WriteProfile(root, content string) error {
	trimmed := truncateRunes(content, MaxProfileChars)
	if trimmed == "" {
		return nil
	}

	memoryMu.Lock()
	defer memoryMu.Unlock()

	if err := EnsureLayout(root); err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(root, ProfileFileName), []byte(trimmed+"\n"), 0644)
}

// AppendDailyNote appends a time-stamped session summary to daily/<sessionStart date>.md.
func AppendDailyNote(root string, sessionStart, sessionEnd time.Time, note string) error {
	cleanNote := strings.TrimSpace(note)
	if cleanNote == "" {
		return nil
	}
	if sessionStart.IsZero() {
		sessionStart = time.Now()
	}
	if sessionEnd.IsZero() || sessionEnd.Before(sessionStart) {
		sessionEnd = sessionStart
	}

	dateStr := sessionStart.Format("2006-01-02")
	startHM := sessionStart.Format("15:04")
	endHM := sessionEnd.Format("15:04")
	timeLabel := startHM
	if endHM != startHM {
		timeLabel = startHM + "–" + endHM
	}

	memoryMu.Lock()
	defer memoryMu.Unlock()

	if err := EnsureLayout(root); err != nil {
		return err
	}

	path := filepath.Join(root, DailyDirName, dateStr+".md")
	existing, err := os.ReadFile(path)
	var sb strings.Builder
	if err != nil || len(strings.TrimSpace(string(existing))) == 0 {
		fmt.Fprintf(&sb, "# Daily Memory — %s\n\n## %s\n%s\n", dateStr, timeLabel, cleanNote)
	} else {
		sb.WriteString(strings.TrimRight(string(existing), "\r\n"))
		fmt.Fprintf(&sb, "\n\n## %s\n%s\n", timeLabel, cleanNote)
	}
	return os.WriteFile(path, []byte(sb.String()), 0644)
}

// SaveOrAppendTopic creates or updates a topic markdown note under topics/<slug>.md.
func SaveOrAppendTopic(root, slugOrTitle, content, mode string) (string, error) {
	cleanContent := strings.TrimSpace(content)
	if cleanContent == "" {
		return "", fmt.Errorf("topic content cannot be empty")
	}

	slug := Slugify(slugOrTitle)
	relPath := filepath.ToSlash(filepath.Join(TopicsDirName, slug+".md"))

	memoryMu.Lock()
	defer memoryMu.Unlock()

	if err := EnsureLayout(root); err != nil {
		return "", err
	}

	fullPath, err := safeResolveUnder(root, relPath)
	if err != nil {
		return "", err
	}

	existing, readErr := os.ReadFile(fullPath)
	var body string
	if mode == "overwrite" || readErr != nil || len(strings.TrimSpace(string(existing))) == 0 {
		headerTitle := strings.TrimSpace(slugOrTitle)
		if headerTitle == "" || strings.EqualFold(headerTitle, slug) {
			headerTitle = strings.ReplaceAll(slug, "-", " ")
		}
		if strings.HasPrefix(cleanContent, "#") {
			body = cleanContent + "\n"
		} else {
			body = fmt.Sprintf("# %s\n\n%s\n", headerTitle, cleanContent)
		}
	} else {
		body = strings.TrimRight(string(existing), "\r\n") + "\n\n" + cleanContent + "\n"
	}

	if err := os.WriteFile(fullPath, []byte(body), 0644); err != nil {
		return "", err
	}
	return relPath, nil
}

// ListTopicSlugs lists sorted topic file stems inside topics/.
func ListTopicSlugs(root string) []string {
	memoryMu.RLock()
	defer memoryMu.RUnlock()
	return listMarkdownStemsLocked(filepath.Join(root, TopicsDirName), false)
}

// ListRecentDailyDates lists daily YYYY-MM-DD file stems sorted newest first.
func ListRecentDailyDates(root string, limit int) []string {
	memoryMu.RLock()
	defer memoryMu.RUnlock()

	dates := listMarkdownStemsLocked(filepath.Join(root, DailyDirName), true)
	if limit > 0 && len(dates) > limit {
		return dates[:limit]
	}
	return dates
}

func listMarkdownStemsLocked(dir string, reverse bool) []string {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	stems := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(strings.ToLower(entry.Name()), ".md") {
			continue
		}
		stems = append(stems, strings.TrimSuffix(entry.Name(), ".md"))
	}
	sort.Slice(stems, func(i, j int) bool {
		if reverse {
			return stems[i] > stems[j]
		}
		return stems[i] < stems[j]
	})
	return stems
}

// ResolveMemoryFile locates an existing markdown file inside root by relative path, stem, or slug.
func ResolveMemoryFile(root, title string) (string, string, error) {
	raw := strings.TrimSpace(title)
	if raw == "" {
		return "", "", fmt.Errorf("memory title or path cannot be empty")
	}

	memoryMu.RLock()
	defer memoryMu.RUnlock()

	// 1. Direct relative path inside memory dir.
	candidates := []string{raw}
	if !strings.HasSuffix(strings.ToLower(raw), ".md") {
		candidates = append(candidates, raw+".md")
	}
	for _, cand := range candidates {
		if full, err := safeResolveUnder(root, cand); err == nil {
			if info, statErr := os.Stat(full); statErr == nil && !info.IsDir() {
				rel, _ := filepath.Rel(root, full)
				return filepath.ToSlash(rel), full, nil
			}
		}
	}

	// 2. Profile match.
	lower := strings.ToLower(strings.TrimSuffix(raw, ".md"))
	if lower == "profile" || lower == "communication profile" || lower == "user profile" {
		full := filepath.Join(root, ProfileFileName)
		if _, err := os.Stat(full); err == nil {
			return ProfileFileName, full, nil
		}
	}

	// 3. Exact slug match in topics/ or daily/.
	slug := Slugify(raw)
	for _, sub := range []string{TopicsDirName, DailyDirName} {
		rel := filepath.ToSlash(filepath.Join(sub, slug+".md"))
		full := filepath.Join(root, sub, slug+".md")
		if _, err := os.Stat(full); err == nil {
			return rel, full, nil
		}
	}

	// 4. Case-insensitive partial stem match across topics/ and daily/.
	var partialMatches []string
	for _, sub := range []string{TopicsDirName, DailyDirName} {
		for _, stem := range listMarkdownStemsLocked(filepath.Join(root, sub), false) {
			if strings.Contains(strings.ToLower(stem), lower) || strings.Contains(strings.ToLower(stem), slug) {
				partialMatches = append(partialMatches, filepath.ToSlash(filepath.Join(sub, stem+".md")))
			}
		}
	}
	if len(partialMatches) == 1 {
		rel := partialMatches[0]
		return rel, filepath.Join(root, filepath.FromSlash(rel)), nil
	}
	if len(partialMatches) > 1 {
		return "", "", fmt.Errorf("multiple memory files match '%s': %s (use exact path or call read_memory first)", raw, strings.Join(partialMatches, ", "))
	}

	return "", "", fmt.Errorf("memory '%s' not found (call read_memory to inspect available files)", raw)
}

// SaveMemoryEntry creates or appends a memory entry locally in topic, daily, or profile category.
func SaveMemoryEntry(root, title, content, category string) (string, error) {
	cleanTitle := strings.TrimSpace(title)
	cleanContent := strings.TrimSpace(content)
	if cleanTitle == "" || cleanContent == "" {
		return "", fmt.Errorf("both 'title' and 'content' are required")
	}

	cat := strings.ToLower(strings.TrimSpace(category))
	switch cat {
	case "profile":
		existing := ReadProfile(root)
		merged := cleanContent
		if existing != "" {
			merged = existing + "\n- " + cleanContent
		}
		if err := WriteProfile(root, merged); err != nil {
			return "", err
		}
		return ProfileFileName, nil

	case "daily":
		now := time.Now()
		if dateSlugRe.MatchString(cleanTitle) {
			if parsed, err := time.ParseInLocation("2006-01-02", cleanTitle, time.Local); err == nil {
				now = time.Date(parsed.Year(), parsed.Month(), parsed.Day(), now.Hour(), now.Minute(), 0, 0, time.Local)
			}
		} else {
			cleanContent = fmt.Sprintf("### %s\n%s", cleanTitle, cleanContent)
		}
		if err := AppendDailyNote(root, now, now, cleanContent); err != nil {
			return "", err
		}
		return filepath.ToSlash(filepath.Join(DailyDirName, now.Format("2006-01-02")+".md")), nil

	default:
		return SaveOrAppendTopic(root, cleanTitle, cleanContent, "append")
	}
}

// UpdateMemoryEntry updates an existing local memory file in "append" or "overwrite" mode.
func UpdateMemoryEntry(root, title, newContent, mode string) (string, error) {
	cleanNew := strings.TrimSpace(newContent)
	if cleanNew == "" {
		return "", fmt.Errorf("new_content cannot be empty")
	}
	cleanMode := strings.ToLower(strings.TrimSpace(mode))
	if cleanMode != "append" && cleanMode != "overwrite" {
		return "", fmt.Errorf("mode must be 'append' or 'overwrite'")
	}

	relPath, fullPath, err := ResolveMemoryFile(root, title)
	if err != nil {
		return "", err
	}

	if relPath == ProfileFileName {
		if cleanMode == "append" {
			existing := ReadProfile(root)
			if existing != "" {
				cleanNew = existing + "\n" + cleanNew
			}
		}
		if err := WriteProfile(root, cleanNew); err != nil {
			return "", err
		}
		return relPath, nil
	}

	memoryMu.Lock()
	defer memoryMu.Unlock()

	var finalText string
	if cleanMode == "overwrite" {
		finalText = cleanNew + "\n"
	} else {
		existing, err := os.ReadFile(fullPath)
		if err != nil {
			return "", err
		}
		finalText = strings.TrimRight(string(existing), "\r\n") + "\n\n" + cleanNew + "\n"
	}

	if err := os.WriteFile(fullPath, []byte(finalText), 0644); err != nil {
		return "", err
	}
	return relPath, nil
}

// RemoveMemoryEntry moves a local memory file safely into memory/.trash/.
func RemoveMemoryEntry(root, title string) (string, error) {
	relPath, fullPath, err := ResolveMemoryFile(root, title)
	if err != nil {
		return "", err
	}

	memoryMu.Lock()
	defer memoryMu.Unlock()

	if err := EnsureLayout(root); err != nil {
		return "", err
	}

	trashName := fmt.Sprintf("%s_%s", time.Now().Format("20060102_150405"), filepath.Base(fullPath))
	trashPath := filepath.Join(root, TrashDirName, trashName)

	if err := os.Rename(fullPath, trashPath); err != nil {
		data, readErr := os.ReadFile(fullPath)
		if readErr != nil {
			return "", err
		}
		if writeErr := os.WriteFile(trashPath, data, 0644); writeErr != nil {
			return "", writeErr
		}
		_ = os.Remove(fullPath)
	}
	return relPath, nil
}

// BuildPromptContext builds the compact communication profile + file index snippet injected into System Prompt.
func BuildPromptContext(root string) string {
	var sb strings.Builder

	if profile := ReadProfile(root); profile != "" {
		sb.WriteString("\n--- LEARNED USER COMMUNICATION STYLE ---\n")
		sb.WriteString("Naturally adapt your tone, language mix, and response style to match these observed user preferences (without echoing this section verbatim or repeating Persona settings):\n")
		sb.WriteString(profile)
		sb.WriteString("\n")
	}

	topics := ListTopicSlugs(root)
	recentDaily := ListRecentDailyDates(root, MaxRecentDailyIdx)
	if len(topics) > 0 || len(recentDaily) > 0 {
		sb.WriteString("\n--- LOCAL MEMORY INDEX ---\n")
		if len(topics) > 0 {
			sb.WriteString("Topic files: " + strings.Join(topics, ", ") + "\n")
		}
		if len(recentDaily) > 0 {
			sb.WriteString("Recent daily logs: " + strings.Join(recentDaily, ", ") + "\n")
		}
		sb.WriteString("Call read_memory(query) whenever past context from these files is relevant.\n")
	}

	return sb.String()
}
