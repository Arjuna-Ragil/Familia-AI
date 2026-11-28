package workspace

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

var ExtractDocumentText func(fileBytes []byte, fileName string, maxChars int) (string, error)

func shouldSkipDir(name string) bool {
	return strings.HasPrefix(name, ".") || strings.EqualFold(name, "node_modules")
}

func isDocumentExt(ext string) bool {
	return ext == ".docx" || ext == ".pdf" || ext == ".pptx" || ext == ".xlsx"
}

func isBinaryBytes(sample []byte) bool {
	if len(sample) > binaryCheckBytes {
		sample = sample[:binaryCheckBytes]
	}
	return bytes.IndexByte(sample, 0) != -1
}

func formatByteSize(size int64) string {
	if size < 1024 {
		return fmt.Sprintf("%d B", size)
	}
	if size < 1024*1024 {
		return fmt.Sprintf("%.1f KB", float64(size)/1024)
	}
	return fmt.Sprintf("%.1f MB", float64(size)/(1024*1024))
}

func clipText(s string, maxLen int) string {
	if maxLen <= 0 || len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "..."
}

func validatePlainTextWriteExt(relativePath string) error {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(relativePath)))
	if ext == ".docx" {
		return fmt.Errorf("for .docx files, use create_word_document instead of plain-text workspace tools")
	}
	switch ext {
	case ".pdf", ".pptx", ".xlsx", ".ppt", ".xls", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".exe", ".dll", ".zip", ".bin", ".vrm", ".fbx":
		return fmt.Errorf("cannot write or edit binary/document format '%s' as plain text", ext)
	}
	return nil
}

func validateFileForTextOp(target, relativePath string, maxBytes int64, opVerb, dirHint string) error {
	info, err := os.Stat(target)
	if err != nil {
		return fmt.Errorf("failed to open '%s': %w", relativePath, err)
	}
	if info.IsDir() {
		if dirHint != "" {
			return fmt.Errorf("'%s' is a directory; %s", relativePath, dirHint)
		}
		return fmt.Errorf("'%s' is a directory, not a file", relativePath)
	}
	if info.Size() > maxBytes {
		return fmt.Errorf("file '%s' (%s) exceeds the %s %s limit", relativePath, formatByteSize(info.Size()), formatByteSize(maxBytes), opVerb)
	}
	return nil
}

func formatBatchOperationResult(verb string, succeeded, failed []string) (string, error) {
	var sb strings.Builder
	fmt.Fprintf(&sb, "Successfully %s %d item(s):\n", verb, len(succeeded))
	for _, s := range succeeded {
		sb.WriteString("- ")
		sb.WriteString(s)
		sb.WriteByte('\n')
	}
	if len(failed) > 0 {
		sb.WriteString("\nFailed items:\n")
		for _, f := range failed {
			sb.WriteString("- ")
			sb.WriteString(f)
			sb.WriteByte('\n')
		}
	}
	return strings.TrimSpace(sb.String()), nil
}
