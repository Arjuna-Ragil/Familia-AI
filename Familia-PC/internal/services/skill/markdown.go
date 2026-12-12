package skill

import (
	"fmt"
	"strconv"
	"strings"
)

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
		case "keywords":
			meta.Keywords = parseKeywordList(val)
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

func parseKeywordList(raw string) []string {
	trimmed := strings.TrimSpace(raw)
	trimmed = strings.TrimPrefix(trimmed, "[")
	trimmed = strings.TrimSuffix(trimmed, "]")
	if trimmed == "" {
		return nil
	}
	parts := strings.Split(trimmed, ",")
	out := make([]string, 0, len(parts))
	seen := make(map[string]struct{}, len(parts))
	for _, p := range parts {
		kw := strings.ToLower(strings.TrimSpace(strings.Trim(p, `"'`)))
		if kw == "" {
			continue
		}
		if _, dup := seen[kw]; dup {
			continue
		}
		seen[kw] = struct{}{}
		out = append(out, kw)
	}
	return out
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
