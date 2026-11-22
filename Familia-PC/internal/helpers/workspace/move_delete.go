package workspace

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type MoveItem struct {
	Source      string `json:"source"`
	Destination string `json:"destination"`
}

func moveSingleItem(root, sourceRel, destRel string, overwrite bool) (string, error) {
	src, err := ResolvePath(sourceRel)
	if err != nil {
		return "", err
	}
	dst, err := ResolvePath(destRel)
	if err != nil {
		return "", err
	}

	srcDisp := DisplayRel(root, src, sourceRel)
	dstDisp := DisplayRel(root, dst, destRel)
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

func MoveItems(items []MoveItem, overwrite bool) (string, error) {
	if len(items) == 0 {
		return "", fmt.Errorf("no items provided to move")
	}

	root, err := EnsureDir()
	if err != nil {
		return "", err
	}

	var moved []string
	var failures []string
	for _, item := range items {
		summary, moveErr := moveSingleItem(root, item.Source, item.Destination, overwrite)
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

func softDeleteSingleItem(root, batchDir, relativePath string) (string, error) {
	src, err := ResolvePath(relativePath)
	if err != nil {
		return "", err
	}

	srcDisp := DisplayRel(root, src, relativePath)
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

	return fmt.Sprintf("'%s' -> '%s'", srcDisp, DisplayRel(root, trashDst, trashDst)), nil
}

// soft-delete
func DeleteItems(paths []string) (string, error) {
	if len(paths) == 0 {
		return "", fmt.Errorf("no paths provided to delete")
	}

	root, err := EnsureDir()
	if err != nil {
		return "", err
	}

	batchDir := allocateTrashBatchDir(root, time.Now())
	var deleted []string
	var failures []string

	for _, p := range paths {
		summary, delErr := softDeleteSingleItem(root, batchDir, p)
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
