package workspace

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

func ListFiles(relativePath string, maxDepth int) (string, error) {
	targetDir, err := ResolveSubdir(relativePath)
	if err != nil {
		return "", err
	}

	info, err := os.Stat(targetDir)
	if err != nil {
		return "", fmt.Errorf("cannot access workspace directory '%s': %w", relativePath, err)
	}
	if !info.IsDir() {
		return "", fmt.Errorf("'%s' is a file, not a directory", relativePath)
	}

	if maxDepth <= 0 {
		maxDepth = defaultListMaxDepth
	} else if maxDepth > maxAllowedListDepth {
		maxDepth = maxAllowedListDepth
	}

	root, _ := GetDir()
	entries := make([]string, 0, 32)
	truncated := false

	walkErr := filepath.WalkDir(targetDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil || path == targetDir {
			return nil
		}

		if d.IsDir() && shouldSkipDir(d.Name()) {
			return filepath.SkipDir
		}

		relFromTarget, err := filepath.Rel(targetDir, path)
		if err != nil {
			return nil
		}
		depth := strings.Count(relFromTarget, string(filepath.Separator)) + 1
		if depth > maxDepth {
			if d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}

		if len(entries) >= maxListEntries {
			truncated = true
			return fs.SkipAll
		}

		slashRel := DisplayRel(root, path, relFromTarget)
		if d.IsDir() {
			entries = append(entries, fmt.Sprintf("[DIR] %s/", slashRel))
			if depth == maxDepth {
				return filepath.SkipDir
			}
			return nil
		}

		fInfo, statErr := d.Info()
		if statErr != nil {
			entries = append(entries, slashRel)
			return nil
		}
		entries = append(entries, fmt.Sprintf("%s (%s, %s)", slashRel, formatByteSize(fInfo.Size()), fInfo.ModTime().Format("2006-01-02")))
		return nil
	})
	if walkErr != nil {
		return "", walkErr
	}

	if len(entries) == 0 {
		if strings.TrimSpace(relativePath) == "" {
			return "Workspace folder (Documents/Familia) is currently empty.", nil
		}
		return fmt.Sprintf("Directory '%s' is empty.", relativePath), nil
	}

	var sb strings.Builder
	scopeLabel := "Documents/Familia"
	if strings.TrimSpace(relativePath) != "" {
		scopeLabel = "Documents/Familia/" + strings.Trim(filepath.ToSlash(relativePath), "/")
	}
	fmt.Fprintf(&sb, "Workspace listing (%s, max_depth=%d):\n", scopeLabel, maxDepth)
	for _, entry := range entries {
		sb.WriteString("- ")
		sb.WriteString(entry)
		sb.WriteByte('\n')
	}
	if truncated {
		fmt.Fprintf(&sb, "\n[Truncated: showing first %d entries. Narrow the path or reduce max_depth to inspect specific subfolders.]", maxListEntries)
	}
	return strings.TrimSpace(sb.String()), nil
}

func ReadFile(relativePath string, startLine, endLine int) (string, error) {
	target, err := ResolvePath(relativePath)
	if err != nil {
		return "", err
	}
	if err := validateFileForTextOp(target, relativePath, maxReadFileBytes, "read", "use list_workspace_files instead"); err != nil {
		return "", err
	}

	raw, err := os.ReadFile(target)
	if err != nil {
		return "", fmt.Errorf("failed to read '%s': %w", relativePath, err)
	}

	ext := strings.ToLower(filepath.Ext(target))
	var content string
	if isDocumentExt(ext) {
		if ExtractDocumentText == nil {
			return "", fmt.Errorf("document extractor unavailable for '%s'", relativePath)
		}
		extracted, docErr := ExtractDocumentText(raw, filepath.Base(target), 0)
		if docErr != nil {
			return "", docErr
		}
		content = strings.ReplaceAll(extracted, "\r\n", "\n")
	} else {
		if isBinaryBytes(raw) {
			return "", fmt.Errorf("file '%s' appears to be binary and cannot be read as text", relativePath)
		}
		content = strings.ReplaceAll(string(raw), "\r\n", "\n")
	}

	root, _ := GetDir()
	return paginateFileLines(DisplayRel(root, target, relativePath), content, startLine, endLine), nil
}

func paginateFileLines(displayPath, content string, startLine, endLine int) string {
	lines := strings.Split(content, "\n")
	if len(lines) > 0 && lines[len(lines)-1] == "" {
		lines = lines[:len(lines)-1]
	}
	totalLines := len(lines)
	if totalLines == 0 {
		return fmt.Sprintf("[File: %s | Empty file]", displayPath)
	}

	if startLine <= 0 {
		startLine = 1
	}
	if startLine > totalLines {
		return fmt.Sprintf("[File: %s only has %d lines; requested start_line=%d]", displayPath, totalLines, startLine)
	}

	if endLine <= 0 || endLine < startLine || endLine-startLine+1 > defaultReadLines {
		endLine = startLine + defaultReadLines - 1
	}
	if endLine > totalLines {
		endLine = totalLines
	}

	var sb strings.Builder
	actualEnd := startLine - 1
	charCount := 0

	for i := startLine; i <= endLine; i++ {
		lineText := fmt.Sprintf("%d: %s\n", i, lines[i-1])
		if charCount+len(lineText) > maxReadChars {
			if actualEnd < startLine {
				sb.WriteString(clipText(lineText, maxReadChars))
				sb.WriteByte('\n')
				actualEnd = i
			}
			break
		}
		sb.WriteString(lineText)
		charCount += len(lineText)
		actualEnd = i
	}

	header := fmt.Sprintf("[File: %s | Lines %d-%d of %d]\n", displayPath, startLine, actualEnd, totalLines)
	if actualEnd < totalLines {
		return header + sb.String() + fmt.Sprintf("\n[Truncated: showing lines %d-%d of %d. Call read_workspace_file with start_line=%d to continue.]", startLine, actualEnd, totalLines, actualEnd+1)
	}
	return strings.TrimRight(header+sb.String(), "\n")
}
