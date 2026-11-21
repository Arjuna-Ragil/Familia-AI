package helpers

import (
	"Familia/internal"
	"bufio"
	"bytes"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	defaultListMaxDepth   = 3
	maxAllowedListDepth   = 6
	maxListEntries        = 150
	defaultReadLines      = 250
	maxReadChars          = 16000
	maxReadFileBytes      = 10 * 1024 * 1024
	maxSearchFileBytes    = 2 * 1024 * 1024
	maxSearchMatches      = 30
	binaryCheckBytes      = 8192
	maxScannerTokenBytes  = 256 * 1024
	workspaceTrashDirName = ".trash"
)

// GetHomeWorkspaceDir returns Charlotte's default personal home folder (~/Documents/Familia).
func GetHomeWorkspaceDir() (string, error) {
	homeDir, err := os.UserHomeDir()
	if err != nil || strings.TrimSpace(homeDir) == "" {
		homeDir = "."
	}
	return filepath.Clean(filepath.Join(homeDir, "Documents", "Familia")), nil
}

// EnsureHomeWorkspaceDir creates ~/Documents/Familia if missing and returns its path.
func EnsureHomeWorkspaceDir() (string, error) {
	dir, err := GetHomeWorkspaceDir()
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(dir, 0755); err != nil {
		return "", fmt.Errorf("failed to create home workspace directory: %w", err)
	}
	return dir, nil
}

// GetWorkspaceDir returns the active workspace root: FocusFolder when set,
// otherwise the default personal home folder (~/Documents/Familia).
func GetWorkspaceDir() (string, error) {
	if focus := internal.GetFocusFolder(); focus != "" {
		cleaned := filepath.Clean(focus)
		info, err := os.Stat(cleaned)
		if err != nil || !info.IsDir() {
			return "", fmt.Errorf("focus folder '%s' does not exist or is not a directory; ask the user to select a new folder or reset via select_focus_folder", cleaned)
		}
		return cleaned, nil
	}
	return GetHomeWorkspaceDir()
}

// EnsureWorkspaceDir ensures the active workspace root exists (creating ~/Documents/Familia if needed).
func EnsureWorkspaceDir() (string, error) {
	if focus := internal.GetFocusFolder(); focus != "" {
		return GetWorkspaceDir()
	}
	return EnsureHomeWorkspaceDir()
}

// rejecting path traversal attempts outside the root.
func ResolveWorkspacePath(relativePath string) (string, error) {
	root, err := GetWorkspaceDir()
	if err != nil {
		return "", err
	}

	trimmed := strings.TrimSpace(relativePath)
	if trimmed == "" {
		return "", fmt.Errorf("path cannot be empty")
	}
	if filepath.IsAbs(trimmed) {
		return "", fmt.Errorf("absolute paths are not allowed inside workspace: %s", relativePath)
	}

	resolved := filepath.Clean(filepath.Join(root, trimmed))
	rel, err := filepath.Rel(root, resolved)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("path escapes workspace root: %s", relativePath)
	}
	return resolved, nil
}

func ResolveWorkspaceSubdir(relativePath string) (string, error) {
	root, err := EnsureWorkspaceDir()
	if err != nil {
		return "", err
	}
	trimmed := strings.TrimSpace(relativePath)
	if trimmed == "" || trimmed == "." || trimmed == "/" || trimmed == `\` {
		return root, nil
	}
	return ResolveWorkspacePath(trimmed)
}

func shouldSkipWorkspaceDir(name string) bool {
	return strings.HasPrefix(name, ".") || strings.EqualFold(name, "node_modules")
}

func isDocumentExt(ext string) bool {
	return ext == ".docx" || ext == ".pdf"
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

func ListWorkspaceFiles(relativePath string, maxDepth int) (string, error) {
	targetDir, err := ResolveWorkspaceSubdir(relativePath)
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

	root, _ := GetWorkspaceDir()
	entries := make([]string, 0, 32)
	truncated := false

	walkErr := filepath.WalkDir(targetDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if path == targetDir {
			return nil
		}

		if d.IsDir() && shouldSkipWorkspaceDir(d.Name()) {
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

		relFromRoot, err := filepath.Rel(root, path)
		if err != nil {
			relFromRoot = relFromTarget
		}
		slashRel := filepath.ToSlash(relFromRoot)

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

func ReadWorkspaceFile(relativePath string, startLine, endLine int) (string, error) {
	target, err := ResolveWorkspacePath(relativePath)
	if err != nil {
		return "", err
	}

	info, err := os.Stat(target)
	if err != nil {
		return "", fmt.Errorf("failed to open '%s': %w", relativePath, err)
	}
	if info.IsDir() {
		return "", fmt.Errorf("'%s' is a directory; use list_workspace_files instead", relativePath)
	}
	if info.Size() > maxReadFileBytes {
		return "", fmt.Errorf("file '%s' (%s) exceeds the 10 MB read limit", relativePath, formatByteSize(info.Size()))
	}

	raw, err := os.ReadFile(target)
	if err != nil {
		return "", fmt.Errorf("failed to read '%s': %w", relativePath, err)
	}

	ext := strings.ToLower(filepath.Ext(target))
	var content string
	if isDocumentExt(ext) {
		extracted, docErr := ExtractDocumentBytesText(raw, filepath.Base(target), 0)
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

	root, _ := GetWorkspaceDir()
	rel, err := filepath.Rel(root, target)
	if err != nil {
		rel = relativePath
	}
	return paginateFileLines(filepath.ToSlash(rel), content, startLine, endLine), nil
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

	if endLine <= 0 || endLine < startLine {
		endLine = startLine + defaultReadLines - 1
	} else if endLine-startLine+1 > defaultReadLines {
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

func SearchWorkspace(query, relativePath string) (string, error) {
	trimmedQuery := strings.TrimSpace(query)
	if trimmedQuery == "" {
		return "", fmt.Errorf("search query cannot be empty")
	}
	lowerQuery := strings.ToLower(trimmedQuery)

	targetDir, err := ResolveWorkspaceSubdir(relativePath)
	if err != nil {
		return "", err
	}

	info, err := os.Stat(targetDir)
	if err != nil || !info.IsDir() {
		return "", fmt.Errorf("cannot search workspace directory '%s'", relativePath)
	}

	root, _ := GetWorkspaceDir()
	var nameMatches []string
	var contentMatches []string
	nameTruncated := false
	contentTruncated := false

	walkErr := filepath.WalkDir(targetDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil || path == targetDir {
			return nil
		}
		if d.IsDir() && shouldSkipWorkspaceDir(d.Name()) {
			return filepath.SkipDir
		}

		rel, relErr := filepath.Rel(root, path)
		if relErr != nil {
			rel = d.Name()
		}
		slashRel := filepath.ToSlash(rel)

		if strings.Contains(strings.ToLower(d.Name()), lowerQuery) {
			if len(nameMatches) < maxSearchMatches {
				if d.IsDir() {
					nameMatches = append(nameMatches, fmt.Sprintf("[DIR] %s/", slashRel))
				} else {
					nameMatches = append(nameMatches, slashRel)
				}
			} else {
				nameTruncated = true
			}
		}

		if d.IsDir() {
			return nil
		}

		ext := strings.ToLower(filepath.Ext(d.Name()))
		if isDocumentExt(ext) {
			return nil
		}

		if len(contentMatches) >= maxSearchMatches {
			contentTruncated = true
			return nil
		}

		fInfo, statErr := d.Info()
		if statErr != nil || fInfo.Size() == 0 || fInfo.Size() > maxSearchFileBytes {
			return nil
		}

		matches, truncatedHere := searchPlainTextFile(path, slashRel, lowerQuery, maxSearchMatches-len(contentMatches))
		contentMatches = append(contentMatches, matches...)
		if truncatedHere {
			contentTruncated = true
		}
		return nil
	})
	if walkErr != nil {
		return "", walkErr
	}

	if len(nameMatches) == 0 && len(contentMatches) == 0 {
		return fmt.Sprintf("No matches found for '%s' in workspace.", trimmedQuery), nil
	}

	var sb strings.Builder
	fmt.Fprintf(&sb, "Workspace search results for '%s':\n", trimmedQuery)

	if len(nameMatches) > 0 {
		sb.WriteString("\nFilename matches:\n")
		for _, m := range nameMatches {
			sb.WriteString("- ")
			sb.WriteString(m)
			sb.WriteByte('\n')
		}
		if nameTruncated {
			fmt.Fprintf(&sb, "[Filename matches capped at %d]\n", maxSearchMatches)
		}
	}

	if len(contentMatches) > 0 {
		sb.WriteString("\nPlain-text content matches:\n")
		for _, m := range contentMatches {
			sb.WriteString("- ")
			sb.WriteString(m)
			sb.WriteByte('\n')
		}
		if contentTruncated {
			fmt.Fprintf(&sb, "[Content matches capped at %d. Use a more specific query or subfolder path.]\n", maxSearchMatches)
		}
	}

	return strings.TrimSpace(sb.String()), nil
}

func searchPlainTextFile(fullPath, displayPath, lowerQuery string, remainingBudget int) ([]string, bool) {
	if remainingBudget <= 0 {
		return nil, true
	}

	f, err := os.Open(fullPath)
	if err != nil {
		return nil, false
	}
	defer func() { _ = f.Close() }()

	head := make([]byte, binaryCheckBytes)
	n, readErr := io.ReadFull(f, head)
	if readErr != nil && readErr != io.EOF && readErr != io.ErrUnexpectedEOF {
		return nil, false
	}
	head = head[:n]
	if isBinaryBytes(head) {
		return nil, false
	}

	reader := io.MultiReader(bytes.NewReader(head), f)
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 0, 16*1024), maxScannerTokenBytes)

	var matches []string
	lineNum := 0
	for scanner.Scan() {
		lineNum++
		line := scanner.Text()
		if strings.Contains(strings.ToLower(line), lowerQuery) {
			matches = append(matches, fmt.Sprintf("%s:%d: %s", displayPath, lineNum, clipText(strings.TrimSpace(line), 180)))
			if len(matches) >= remainingBudget {
				return matches, true
			}
		}
	}
	if err := scanner.Err(); err != nil {
		return nil, false
	}
	return matches, false
}

func validatePlainTextWriteExt(relativePath string) error {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(relativePath)))
	if ext == ".docx" {
		return fmt.Errorf("for .docx files, use create_word_document instead of plain-text workspace tools")
	}
	switch ext {
	case ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".exe", ".dll", ".zip", ".bin", ".vrm", ".fbx":
		return fmt.Errorf("cannot write or edit binary/document format '%s' as plain text", ext)
	}
	return nil
}

func WriteWorkspaceFile(relativePath, content string, overwrite bool) (string, error) {
	if _, err := EnsureWorkspaceDir(); err != nil {
		return "", err
	}
	target, err := ResolveWorkspacePath(relativePath)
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

	root, _ := GetWorkspaceDir()
	rel, err := filepath.Rel(root, target)
	if err != nil {
		rel = relativePath
	}
	return fmt.Sprintf("Successfully wrote '%s' (%d bytes).", filepath.ToSlash(rel), len(content)), nil
}

// modifies an existing plain-text file using exact search-and-replace,
func EditWorkspaceFile(relativePath, targetText, replacementText string, replaceAll bool) (string, error) {
	target, err := ResolveWorkspacePath(relativePath)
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

	info, err := os.Stat(target)
	if err != nil {
		return "", fmt.Errorf("failed to open '%s': %w", relativePath, err)
	}
	if info.IsDir() {
		return "", fmt.Errorf("'%s' is a directory, not a file", relativePath)
	}
	if info.Size() > maxReadFileBytes {
		return "", fmt.Errorf("file '%s' (%s) exceeds the 10 MB edit limit", relativePath, formatByteSize(info.Size()))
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

	root, _ := GetWorkspaceDir()
	rel, relErr := filepath.Rel(root, target)
	if relErr != nil {
		rel = relativePath
	}
	displayRel := filepath.ToSlash(rel)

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

const (
	autoIncludeMaxLines = 150
	autoIncludeMaxChars = 6000
	autoIncludeHeadTail = 35
)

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

type WorkspaceMoveItem struct {
	Source      string `json:"source"`
	Destination string `json:"destination"`
}

func displayWorkspaceRel(root, absPath, fallback string) string {
	if rel, err := filepath.Rel(root, absPath); err == nil {
		return filepath.ToSlash(rel)
	}
	return filepath.ToSlash(fallback)
}

func moveSingleWorkspaceItem(root, sourceRel, destRel string, overwrite bool) (string, error) {
	src, err := ResolveWorkspacePath(sourceRel)
	if err != nil {
		return "", err
	}
	dst, err := ResolveWorkspacePath(destRel)
	if err != nil {
		return "", err
	}

	srcDisp := displayWorkspaceRel(root, src, sourceRel)
	dstDisp := displayWorkspaceRel(root, dst, destRel)
	if src == dst {
		return fmt.Sprintf("'%s' is already at '%s' (unchanged)", srcDisp, dstDisp), nil
	}

	srcInfo, err := os.Stat(src)
	if err != nil {
		return "", fmt.Errorf("failed to inspect source '%s': %w", srcDisp, err)
	}

	if srcInfo.IsDir() {
		if relInside, relErr := filepath.Rel(src, dst); relErr == nil && relInside != ".." && !strings.HasPrefix(relInside, ".."+string(filepath.Separator)) {
			return "", fmt.Errorf("cannot move directory '%s' inside itself ('%s')", srcDisp, dstDisp)
		}
	}

	if dstInfo, dstErr := os.Stat(dst); dstErr == nil {
		if !overwrite {
			return "", fmt.Errorf("destination '%s' already exists; set overwrite=true to replace it", dstDisp)
		}
		if dstInfo.IsDir() || srcInfo.IsDir() {
			return "", fmt.Errorf("cannot overwrite directory '%s'; move to a new target path instead", dstDisp)
		}
		if err := os.Remove(dst); err != nil {
			return "", fmt.Errorf("failed to replace existing destination '%s': %w", dstDisp, err)
		}
	} else if !os.IsNotExist(dstErr) {
		return "", fmt.Errorf("failed to inspect destination '%s': %w", dstDisp, dstErr)
	}

	if err := os.MkdirAll(filepath.Dir(dst), 0755); err != nil {
		return "", fmt.Errorf("failed to create destination folder for '%s': %w", dstDisp, err)
	}
	if err := os.Rename(src, dst); err != nil {
		return "", fmt.Errorf("failed to move '%s' to '%s': %w", srcDisp, dstDisp, err)
	}

	return fmt.Sprintf("'%s' -> '%s'", srcDisp, dstDisp), nil
}

func MoveWorkspaceItems(items []WorkspaceMoveItem, overwrite bool) (string, error) {
	if len(items) == 0 {
		return "", fmt.Errorf("no items provided to move")
	}

	root, err := EnsureWorkspaceDir()
	if err != nil {
		return "", err
	}

	var moved []string
	var failures []string
	for _, item := range items {
		summary, moveErr := moveSingleWorkspaceItem(root, item.Source, item.Destination, overwrite)
		if moveErr != nil {
			failures = append(failures, moveErr.Error())
			continue
		}
		moved = append(moved, summary)
	}

	if len(moved) == 0 {
		return "", fmt.Errorf("%s", strings.Join(failures, "; "))
	}

	return formatBatchOperationResult("moved", moved, failures)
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

func isTrashRelPath(slashRel string) bool {
	cleaned := strings.Trim(slashRel, "/")
	return cleaned == workspaceTrashDirName || strings.HasPrefix(cleaned, workspaceTrashDirName+"/")
}

func allocateTrashBatchDir(root string, now time.Time) string {
	base := now.Format("20060102_150405")
	candidate := filepath.Join(root, workspaceTrashDirName, base)
	if _, err := os.Stat(candidate); os.IsNotExist(err) {
		return candidate
	}
	for i := 1; i <= 1000; i++ {
		next := filepath.Join(root, workspaceTrashDirName, fmt.Sprintf("%s_%d", base, i))
		if _, err := os.Stat(next); os.IsNotExist(err) {
			return next
		}
	}
	return filepath.Join(root, workspaceTrashDirName, fmt.Sprintf("%s_%d", base, now.UnixNano()))
}

func softDeleteSingleWorkspaceItem(root, batchDir, relativePath string) (string, error) {
	src, err := ResolveWorkspacePath(relativePath)
	if err != nil {
		return "", err
	}

	srcDisp := displayWorkspaceRel(root, src, relativePath)
	if srcDisp == "." || src == root {
		return "", fmt.Errorf("cannot delete workspace root directory")
	}
	if isTrashRelPath(srcDisp) {
		return "", fmt.Errorf("cannot delete '%s': items inside %s cannot be permanently removed by tool", srcDisp, workspaceTrashDirName)
	}

	if _, err := os.Stat(src); err != nil {
		return "", fmt.Errorf("failed to inspect '%s': %w", srcDisp, err)
	}

	trashDst := filepath.Join(batchDir, filepath.FromSlash(srcDisp))
	if err := os.MkdirAll(filepath.Dir(trashDst), 0755); err != nil {
		return "", fmt.Errorf("failed to create %s directory for '%s': %w", workspaceTrashDirName, srcDisp, err)
	}
	if err := os.Rename(src, trashDst); err != nil {
		return "", fmt.Errorf("failed to move '%s' to %s: %w", srcDisp, workspaceTrashDirName, err)
	}

	trashDisp := displayWorkspaceRel(root, trashDst, trashDst)
	return fmt.Sprintf("'%s' -> '%s'", srcDisp, trashDisp), nil
}

// soft-deletes (Documents/Familia/.trash/<timestamp>/<original_relative_path>)
func DeleteWorkspaceItems(paths []string) (string, error) {
	if len(paths) == 0 {
		return "", fmt.Errorf("no paths provided to delete")
	}

	root, err := EnsureWorkspaceDir()
	if err != nil {
		return "", err
	}

	batchDir := allocateTrashBatchDir(root, time.Now())
	var deleted []string
	var failures []string

	for _, p := range paths {
		summary, delErr := softDeleteSingleWorkspaceItem(root, batchDir, p)
		if delErr != nil {
			failures = append(failures, delErr.Error())
			continue
		}
		deleted = append(deleted, summary)
	}

	if len(deleted) == 0 {
		return "", fmt.Errorf("%s", strings.Join(failures, "; "))
	}

	return formatBatchOperationResult("moved to .trash", deleted, failures)
}

var pickFocusDirectoryFn = func() (string, error) {
	if internal.AppCtx == nil {
		return "", fmt.Errorf("app context is not ready to open folder dialog")
	}
	return wailsRuntime.OpenDirectoryDialog(internal.AppCtx, wailsRuntime.OpenDialogOptions{
		Title: "Select Focus Folder for Charlotte",
	})
}

// SelectFocusFolder performs a Human-in-the-Loop folder selection ("pick") or resets back to ~/Documents/Familia ("reset").
func SelectFocusFolder(action string) (string, error) {
	normalized := strings.ToLower(strings.TrimSpace(action))
	if normalized == "" {
		normalized = "pick"
	}

	cfg := internal.GetConfig()
	if cfg == nil {
		return "", fmt.Errorf("failed to load application config")
	}

	switch normalized {
	case "reset":
		cfg.FocusFolder = ""
		if err := internal.SaveConfig(cfg); err != nil {
			return "", fmt.Errorf("failed to reset focus folder: %w", err)
		}
		if internal.AppCtx != nil {
			wailsRuntime.EventsEmit(internal.AppCtx, "focus_folder_changed", "")
		}
		homeDir, _ := EnsureHomeWorkspaceDir()
		return fmt.Sprintf("Successfully reset focus folder back to default workspace: %s", homeDir), nil

	case "pick":
		selected, err := pickFocusDirectoryFn()
		if err != nil {
			return "", fmt.Errorf("failed to open folder picker: %w", err)
		}
		trimmed := strings.TrimSpace(selected)
		if trimmed == "" {
			current := internal.GetFocusFolder()
			if current == "" {
				current, _ = GetHomeWorkspaceDir()
			}
			return fmt.Sprintf("User cancelled folder selection; active workspace remains: %s", current), nil
		}

		cleaned := filepath.Clean(trimmed)
		info, statErr := os.Stat(cleaned)
		if statErr != nil || !info.IsDir() {
			return "", fmt.Errorf("selected path '%s' is not a valid directory", cleaned)
		}

		cfg.FocusFolder = cleaned
		if err := internal.SaveConfig(cfg); err != nil {
			return "", fmt.Errorf("failed to save focus folder: %w", err)
		}
		if internal.AppCtx != nil {
			wailsRuntime.EventsEmit(internal.AppCtx, "focus_folder_changed", cleaned)
		}
		return fmt.Sprintf("Successfully set focus folder to: %s", cleaned), nil

	default:
		return "", fmt.Errorf("invalid select_focus_folder action '%s'; use 'pick' or 'reset'", action)
	}
}
