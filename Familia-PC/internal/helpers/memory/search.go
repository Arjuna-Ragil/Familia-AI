package memory

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

type memoryFileInfo struct {
	relPath string
	full    string
}

func collectMarkdownFiles(root string) []memoryFileInfo {
	var files []memoryFileInfo

	profilePath := filepath.Join(root, ProfileFileName)
	if info, err := os.Stat(profilePath); err == nil && !info.IsDir() {
		files = append(files, memoryFileInfo{relPath: ProfileFileName, full: profilePath})
	}

	for _, stem := range listMarkdownStemsLocked(filepath.Join(root, TopicsDirName), false) {
		rel := filepath.ToSlash(filepath.Join(TopicsDirName, stem+".md"))
		files = append(files, memoryFileInfo{relPath: rel, full: filepath.Join(root, TopicsDirName, stem+".md")})
	}

	for _, stem := range listMarkdownStemsLocked(filepath.Join(root, DailyDirName), true) {
		rel := filepath.ToSlash(filepath.Join(DailyDirName, stem+".md"))
		files = append(files, memoryFileInfo{relPath: rel, full: filepath.Join(root, DailyDirName, stem+".md")})
	}

	return files
}

func formatTreeLocked(root string, files []memoryFileInfo) string {
	if len(files) == 0 {
		return "Local memory is currently empty (no profile, topic, or daily notes yet)."
	}

	var sb strings.Builder
	sb.WriteString("Local Memory File Tree (Documents/Familia/memory):\n")
	for _, f := range files {
		sb.WriteString("- ");sb.WriteString(f.relPath);sb.WriteString("\n")
	}

	if data, err := os.ReadFile(filepath.Join(root, ProfileFileName)); err == nil {
		trimmed := truncateRunes(string(data), MaxProfileChars)
		if trimmed != "" {
			sb.WriteString("\n[profile.md]\n");sb.WriteString(trimmed);sb.WriteString("\n")
		}
	}
	return strings.TrimSpace(sb.String())
}

// lists the local memory file tree (when query is empty/"*"/"tree") or searches matching files/lines.
func ReadMemory(root, query string) (string, error) {
	memoryMu.RLock()
	defer memoryMu.RUnlock()

	files := collectMarkdownFiles(root)
	q := strings.TrimSpace(query)
	qLower := strings.ToLower(q)

	if q == "" || q == "*" || qLower == "tree" || qLower == "list" || qLower == "all" {
		return formatTreeLocked(root, files), nil
	}

	if len(files) == 0 {
		return "Local memory is currently empty (no stored notes yet).", nil
	}

	slugQuery := Slugify(q)
	type scoredMatch struct {
		file      memoryFileInfo
		score     int
		content   string
		lineHits  []string
		nameMatch bool
	}

	tokens := strings.Fields(qLower)
	var matches []scoredMatch

	for _, f := range files {
		rawBytes, err := os.ReadFile(f.full)
		if err != nil {
			continue
		}
		text := string(rawBytes)
		relLower := strings.ToLower(f.relPath)
		stemLower := strings.TrimSuffix(filepath.Base(relLower), ".md")

		score := 0
		nameMatch := false
		if relLower == qLower || stemLower == qLower || stemLower == slugQuery {
			score += 100
			nameMatch = true
		} else if strings.Contains(relLower, qLower) || (slugQuery != "note" && strings.Contains(stemLower, slugQuery)) {
			score += 40
			nameMatch = true
		}

		var lineHits []string
		lines := strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")
		for idx, line := range lines {
			lineLower := strings.ToLower(line)
			if strings.Contains(lineLower, qLower) {
				score += 15
				lineHits = append(lineHits, fmt.Sprintf("L%d: %s", idx+1, strings.TrimSpace(line)))
				continue
			}
			if len(tokens) > 1 {
				allTokensMatch := true
				for _, tok := range tokens {
					if !strings.Contains(lineLower, tok) {
						allTokensMatch = false
						break
					}
				}
				if allTokensMatch {
					score += 10
					lineHits = append(lineHits, fmt.Sprintf("L%d: %s", idx+1, strings.TrimSpace(line)))
				}
			}
		}

		if score > 0 {
			matches = append(matches, scoredMatch{
				file:      f,
				score:     score,
				content:   strings.TrimSpace(text),
				lineHits:  lineHits,
				nameMatch: nameMatch,
			})
		}
	}

	if len(matches) == 0 {
		return fmt.Sprintf("No memory entries matched query %q.\n\n%s", q, formatTreeLocked(root, files)), nil
	}

	sort.Slice(matches, func(i, j int) bool {
		if matches[i].score != matches[j].score {
			return matches[i].score > matches[j].score
		}
		return matches[i].file.relPath < matches[j].file.relPath
	})

	var sb strings.Builder
	fmt.Fprintf(&sb, "Found %d matching memory file(s) for %q:\n", len(matches), q)

	remaining := MaxReadResultChars
	for _, m := range matches {
		if remaining <= 200 {
			sb.WriteString("\n...[additional matches omitted due to length cap]")
			break
		}

		var block strings.Builder
		fmt.Fprintf(&block, "\n=== %s ===\n", m.file.relPath)
		if m.nameMatch || len([]rune(m.content)) <= 2000 {
			block.WriteString(truncateRunes(m.content, remaining-80))
		} else {
			limit := len(m.lineHits)
			if limit > 12 {
				limit = 12
			}
			for _, hit := range m.lineHits[:limit] {
				block.WriteString(hit);block.WriteString("\n")
			}
			if len(m.lineHits) > limit {
				fmt.Fprintf(&block, "...(%d more matching lines; read %s directly for full content)", len(m.lineHits)-limit, m.file.relPath)
			}
		}

		chunk := block.String()
		if len([]rune(chunk)) > remaining {
			chunk = truncateRunes(chunk, remaining)
		}
		sb.WriteString(chunk)
		sb.WriteString("\n")
		remaining -= len([]rune(chunk))
	}

	return strings.TrimSpace(sb.String()), nil
}
