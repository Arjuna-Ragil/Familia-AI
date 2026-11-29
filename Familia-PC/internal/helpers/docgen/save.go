package docgen

import (
	"path/filepath"
	"strings"
)

// SanitizeDocumentFilename cleans a user/LLM-provided filename and ensures it carries the requested extension.
func SanitizeDocumentFilename(raw, fallback, requiredExt string) string {
	name := strings.TrimSpace(raw)
	if name == "" {
		name = fallback
	}
	name = strings.ReplaceAll(name, "\\", "/")
	name = filepath.Base(name)
	for _, ext := range []string{".docx", ".xlsx", ".md", ".csv"} {
		if strings.HasSuffix(strings.ToLower(name), ext) {
			name = name[:len(name)-len(ext)]
			break
		}
	}
	replacer := strings.NewReplacer("<", "_", ">", "_", ":", "_", "\"", "_", "/", "_", "\\", "_", "|", "_", "?", "_", "*", "_")
	name = strings.TrimSpace(replacer.Replace(name))
	if name == "" || name == "." || name == ".." {
		name = fallback
	}
	if !strings.HasPrefix(requiredExt, ".") {
		requiredExt = "." + requiredExt
	}
	return name + requiredExt
}
