package internal

import (
	"flag"
	"io"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"
)

const (
	AppStateDirName = ".familia"
	EnginesDirName  = ".engines"
)

func isTestProcess() bool {
	if flag.Lookup("test.v") != nil {
		return true
	}
	if len(os.Args) > 0 {
		base := strings.ToLower(filepath.Base(os.Args[0]))
		if strings.HasSuffix(base, ".test") || strings.HasSuffix(base, ".test.exe") {
			return true
		}
	}
	return false
}

func isDirWritable(dir string) bool {
	if err := os.MkdirAll(dir, 0755); err != nil {
		return false
	}
	tmp, err := os.CreateTemp(dir, ".familia-write-check-*")
	if err != nil {
		return false
	}
	name := tmp.Name()
	_ = tmp.Close()
	_ = os.Remove(name)
	return true
}

// GetFamiliaHomeDir returns the writable Familia user directory (~/Documents/Familia by default),
// falling back to the OS user config directory if ~/Documents cannot be written (e.g. macOS TCC denial).
func GetFamiliaHomeDir() (string, error) {
	if override := strings.TrimSpace(os.Getenv("FAMILIA_HOME")); override != "" {
		cleaned := filepath.Clean(override)
		_ = os.MkdirAll(cleaned, 0755)
		return cleaned, nil
	}

	var candidates []string
	if homeDir, err := os.UserHomeDir(); err == nil && strings.TrimSpace(homeDir) != "" {
		candidates = append(candidates, filepath.Join(homeDir, "Documents", "Familia"))
	}
	if cfgDir, err := os.UserConfigDir(); err == nil && strings.TrimSpace(cfgDir) != "" {
		candidates = append(candidates, filepath.Join(cfgDir, "Familia"))
	}
	if homeDir, err := os.UserHomeDir(); err == nil && strings.TrimSpace(homeDir) != "" {
		candidates = append(candidates, filepath.Join(homeDir, ".familia"))
	}

	for _, cand := range candidates {
		cleaned := filepath.Clean(cand)
		if isDirWritable(cleaned) {
			return cleaned, nil
		}
	}

	if len(candidates) > 0 {
		return filepath.Clean(candidates[0]), nil
	}
	return filepath.Clean("Familia"), nil
}

func legacyRelativeCandidates(rel string) []string {
	var out []string
	if wd, err := os.Getwd(); err == nil && strings.TrimSpace(wd) != "" && wd != string(filepath.Separator) {
		out = append(out, filepath.Join(wd, rel))
	}
	if exePath, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exePath)
		out = append(out, filepath.Join(exeDir, rel))
		out = append(out, filepath.Join(exeDir, "..", "..", rel))
	}
	return out
}

func copyFileContents(src, dst string, mode os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()

	if err := os.MkdirAll(filepath.Dir(dst), 0755); err != nil {
		return err
	}
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}

func migrateLegacyFile(fileName, target string) {
	if _, err := os.Stat(target); err == nil {
		return
	}
	absTarget, _ := filepath.Abs(target)
	for _, cand := range legacyRelativeCandidates(fileName) {
		absCand, err := filepath.Abs(cand)
		if err != nil || absCand == absTarget {
			continue
		}
		info, err := os.Stat(absCand)
		if err != nil || info.IsDir() || info.Size() == 0 {
			continue
		}
		if err := copyFileContents(absCand, target, 0644); err == nil {
			log.Printf("[Paths] Migrated %s -> %s", absCand, target)
			return
		}
	}
}

func copyDirMissingEntries(srcDir, dstDir string) error {
	return filepath.WalkDir(srcDir, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return nil
		}
		rel, err := filepath.Rel(srcDir, path)
		if err != nil || rel == "." {
			return nil
		}
		dstPath := filepath.Join(dstDir, rel)
		if d.IsDir() {
			return os.MkdirAll(dstPath, 0755)
		}
		if _, err := os.Stat(dstPath); err == nil {
			return nil
		}
		return copyFileContents(path, dstPath, 0644)
	})
}

func migrateLegacyDir(dirName, target string) {
	entries, err := os.ReadDir(target)
	if err == nil && len(entries) > 0 {
		return
	}
	absTarget, _ := filepath.Abs(target)
	for _, cand := range legacyRelativeCandidates(dirName) {
		absCand, err := filepath.Abs(cand)
		if err != nil || absCand == absTarget {
			continue
		}
		info, err := os.Stat(absCand)
		if err != nil || !info.IsDir() {
			continue
		}
		subEntries, err := os.ReadDir(absCand)
		if err != nil || len(subEntries) == 0 {
			continue
		}
		if err := copyDirMissingEntries(absCand, target); err == nil {
			log.Printf("[Paths] Migrated %s -> %s", absCand, target)
			return
		}
	}
}

// ResolveAppDataFile returns the path for internal app state JSON files under ~/Documents/Familia/.familia/.
// Under go test (without FAMILIA_HOME), it returns fileName relative to cwd so tests stay isolated in t.TempDir().
func ResolveAppDataFile(fileName string) string {
	clean := filepath.Base(strings.TrimSpace(fileName))
	if strings.TrimSpace(os.Getenv("FAMILIA_HOME")) == "" && isTestProcess() {
		return clean
	}

	home, err := GetFamiliaHomeDir()
	if err != nil || strings.TrimSpace(home) == "" {
		return clean
	}

	stateDir := filepath.Join(home, AppStateDirName)
	_ = os.MkdirAll(stateDir, 0755)
	target := filepath.Join(stateDir, clean)
	migrateLegacyFile(clean, target)
	return target
}

// ResolveAppSubdir returns a writable directory under ~/Documents/Familia/<dirName> (e.g. models, ext_skills).
// Under go test (without FAMILIA_HOME), it resolves relative to cwd so tests stay isolated in t.TempDir().
func ResolveAppSubdir(dirName string) string {
	clean := filepath.Base(strings.TrimSpace(dirName))
	if strings.TrimSpace(os.Getenv("FAMILIA_HOME")) == "" && isTestProcess() {
		_ = os.MkdirAll(clean, 0755)
		abs, err := filepath.Abs(clean)
		if err == nil {
			return abs
		}
		return clean
	}

	home, err := GetFamiliaHomeDir()
	if err != nil || strings.TrimSpace(home) == "" {
		_ = os.MkdirAll(clean, 0755)
		abs, _ := filepath.Abs(clean)
		return abs
	}

	target := filepath.Join(home, clean)
	_ = os.MkdirAll(target, 0755)
	migrateLegacyDir(clean, target)
	return target
}

// ResolveEngineDir returns ~/Documents/Familia/.engines/<engineName> (isolated in cwd under go test).
func ResolveEngineDir(engineName string) string {
	clean := filepath.Base(strings.TrimSpace(engineName))
	if strings.TrimSpace(os.Getenv("FAMILIA_HOME")) == "" && isTestProcess() {
		target := filepath.Join(EnginesDirName, clean)
		_ = os.MkdirAll(target, 0755)
		abs, err := filepath.Abs(target)
		if err == nil {
			return abs
		}
		return target
	}

	home, err := GetFamiliaHomeDir()
	if err != nil || strings.TrimSpace(home) == "" {
		target := filepath.Join(EnginesDirName, clean)
		_ = os.MkdirAll(target, 0755)
		abs, _ := filepath.Abs(target)
		return abs
	}

	target := filepath.Join(home, EnginesDirName, clean)
	_ = os.MkdirAll(target, 0755)
	return target
}
