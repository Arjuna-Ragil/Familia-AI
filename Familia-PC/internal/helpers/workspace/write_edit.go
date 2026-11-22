package workspace

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

const (
	autoIncludeMaxLines = 150
	autoIncludeMaxChars = 6000
	autoIncludeHeadTail = 35
)

func WriteFile(relativePath, content string, overwrite bool) (string, error) {
	if _, err := EnsureDir(); err != nil {
		return "", err
	}
	target, err := ResolvePath(relativePath)
	if err != nil {
		return "", err
	}
	if err := validatePlainTextWriteExt(relativePath); err != nil {
		return "", err
	}
	if isBinaryBytes([]byte(content)) {
		return "", fmt.Errorf("binary content cannot be written with write_workspace_file")
	}

	if info, statErr := os.Stat(target); statErr == nil {
		if info.IsDir() {
			return "", fmt.Errorf("'%s' is a directory, not a file", relativePath)
		}
		if !overwrite {
			return "", fmt.Errorf("file '%s' already exists; set overwrite=true to replace it or use edit_workspace_file", relativePath)
		}
	} else if !os.IsNotExist(statErr) {
		return "", fmt.Errorf("failed to inspect '%s': %w", relativePath, statErr)
	}

	if err := os.MkdirAll(filepath.Dir(target), 0755); err != nil {
		return "", fmt.Errorf("failed to create parent directory for '%s': %w", relativePath, err)
	}
	if err := os.WriteFile(target, []byte(content), 0644); err != nil {
		return "", fmt.Errorf("failed to write '%s': %w", relativePath, err)
	}

	root, _ := GetDir()
	return fmt.Sprintf("Successfully wrote '%s' (%d bytes).", DisplayRel(root, target, relativePath), len(content)), nil
}

// Uses exact substring replacement in an existing workspace file.
func EditFile(relativePath, targetText, replacementText string, replaceAll bool) (string, error) {
	target, err := ResolvePath(relativePath)
	if err != nil {
		return "", err
	}
	if err := validatePlainTextWriteExt(relativePath); err != nil {
		return "", err
	}
	if targetText == "" && !replaceAll {
		return "", fmt.Errorf("target text cannot be empty (or set replace_all=true to replace the entire file)")
	}
	if isBinaryBytes([]byte(replacementText)) {
		return "", fmt.Errorf("binary content cannot be written with edit_workspace_file")
	}
	if err := validateFileForTextOp(target, relativePath, maxReadFileBytes, "edit", ""); err != nil {
		return "", err
	}

	raw, err := os.ReadFile(target)
	if err != nil {
		return "", fmt.Errorf("failed to read '%s': %w", relativePath, err)
	}
	if isBinaryBytes(raw) {
		return "", fmt.Errorf("file '%s' appears to be binary and cannot be edited as text", relativePath)
	}

	hasCRLF := bytes.Contains(raw, []byte("\r\n"))
	normContent := strings.ReplaceAll(string(raw), "\r\n", "\n")
	normTarget := strings.ReplaceAll(targetText, "\r\n", "\n")
	normReplacement := strings.ReplaceAll(replacementText, "\r\n", "\n")

	root, _ := GetDir()
	displayRel := DisplayRel(root, target, relativePath)

	var updated string
	replacedCount := 1
	if targetText == "" && replaceAll {
		updated = normReplacement
	} else {
		matchCount := strings.Count(normContent, normTarget)
		if matchCount == 0 {
			return "", fmt.Errorf("%s", buildEditTargetNotFoundError(displayRel, normContent))
		}
		if matchCount > 1 && !replaceAll {
			return "", fmt.Errorf("target text matched %d places in '%s'; include 1-3 surrounding lines for a unique match or set replace_all=true", matchCount, displayRel)
		}

		if replaceAll {
			updated = strings.ReplaceAll(normContent, normTarget, normReplacement)
			replacedCount = matchCount
		} else {
			updated = strings.Replace(normContent, normTarget, normReplacement, 1)
		}
	}

	if hasCRLF {
		updated = strings.ReplaceAll(updated, "\n", "\r\n")
	}

	if err := os.WriteFile(target, []byte(updated), 0644); err != nil {
		return "", fmt.Errorf("failed to save edited '%s': %w", displayRel, err)
	}

	return fmt.Sprintf("Successfully edited '%s' (%d occurrence(s) replaced).", displayRel, replacedCount), nil
}

func buildEditTargetNotFoundError(displayRel, normContent string) string {
	lines := strings.Split(normContent, "\n")
	totalLines := len(lines)
	if totalLines > 0 && lines[totalLines-1] == "" {
		totalLines--
		lines = lines[:totalLines]
	}

	if totalLines <= autoIncludeMaxLines && len(normContent) <= autoIncludeMaxChars {
		return fmt.Sprintf(
			"target text not found in '%s'. Copy the exact existing text from below (without adding line numbers) and retry edit_workspace_file:\n--- ACTUAL FILE CONTENT (%s, %d lines) ---\n%s\n--- END FILE CONTENT ---",
			displayRel, displayRel, totalLines, strings.TrimRight(normContent, "\n"),
		)
	}

	head := strings.Join(lines[:autoIncludeHeadTail], "\n")
	tail := strings.Join(lines[totalLines-autoIncludeHeadTail:], "\n")
	return fmt.Sprintf(
		"target text not found in '%s' (%d lines total). Use search_workspace or read_workspace_file to inspect middle sections, or copy exact text from head/tail below:\n--- FIRST %d LINES ---\n%s\n--- LAST %d LINES ---\n%s\n--- END EXCERPT ---",
		displayRel, totalLines, autoIncludeHeadTail, head, autoIncludeHeadTail, tail,
	)
}
