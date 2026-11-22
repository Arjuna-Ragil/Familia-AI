package workspace

import (
	"bufio"
	"bytes"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

func Search(query, relativePath string) (string, error) {
	trimmedQuery := strings.TrimSpace(query)
	if trimmedQuery == "" {
		return "", fmt.Errorf("search query cannot be empty")
	}
	lowerQuery := strings.ToLower(trimmedQuery)

	targetDir, err := ResolveSubdir(relativePath)
	if err != nil {
		return "", err
	}

	info, err := os.Stat(targetDir)
	if err != nil || !info.IsDir() {
		return "", fmt.Errorf("cannot search workspace directory '%s'", relativePath)
	}

	root, _ := GetDir()
	var nameMatches []string
	var contentMatches []string
	nameTruncated := false
	contentTruncated := false

	walkErr := filepath.WalkDir(targetDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil || path == targetDir {
			return nil
		}
		if d.IsDir() && shouldSkipDir(d.Name()) {
			return filepath.SkipDir
		}

		slashRel := DisplayRel(root, path, d.Name())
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

		if d.IsDir() || isDocumentExt(strings.ToLower(filepath.Ext(d.Name()))) {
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

	scanner := bufio.NewScanner(io.MultiReader(bytes.NewReader(head), f))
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
