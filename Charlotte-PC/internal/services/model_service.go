package services

import (
	"context"
	"encoding/base64"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type ModelInfo struct {
	Name     string `json:"name"`
	FileName string `json:"fileName"`
	Path     string `json:"path"`
	URL      string `json:"url"`
	Size     int64  `json:"size"`
}

type ModelService struct {
	modelsDir string
}

func resolveModelsDir() string {
	if info, err := os.Stat("models"); err == nil && info.IsDir() {
		abs, _ := filepath.Abs("models")
		return abs
	}

	if exePath, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exePath)
		candidate := filepath.Join(exeDir, "models")
		if info, err := os.Stat(candidate); err == nil && info.IsDir() {
			return candidate
		}
		parentCandidate := filepath.Join(exeDir, "..", "..", "models")
		if info, err := os.Stat(parentCandidate); err == nil && info.IsDir() {
			abs, _ := filepath.Abs(parentCandidate)
			return abs
		}
	}
	_ = os.MkdirAll("models", 0755)
	abs, _ := filepath.Abs("models")
	return abs
}

func NewModelService() *ModelService {
	dir := resolveModelsDir()
	log.Printf("[ModelService] Using models directory: %s", dir)
	return &ModelService{
		modelsDir: dir,
	}
}

func (s *ModelService) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if after, ok :=strings.CutPrefix(r.URL.Path, "/models/"); ok  {
		fileName := after
		if unescaped, err := url.PathUnescape(fileName); err == nil {
			fileName = unescaped
		}

		filePath := filepath.Join(s.modelsDir, filepath.Clean(fileName))
		if info, err := os.Stat(filePath); err == nil && !info.IsDir() {
			w.Header().Set("Content-Type", "application/octet-stream")
			http.ServeFile(w, r, filePath)
			return
		}
	}
	http.NotFound(w, r)
}

func (s *ModelService) GetModels() ([]ModelInfo, error) {
	if err := os.MkdirAll(s.modelsDir, 0755); err != nil {
		return nil, err
	}

	entries, err := os.ReadDir(s.modelsDir)
	if err != nil {
		return nil, fmt.Errorf("failed to read models directory: %w", err)
	}

	var models []ModelInfo
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}

		name := entry.Name()
		if strings.HasSuffix(strings.ToLower(name), ".vrm") {
			info, err := entry.Info()
			size := int64(0)
			if err == nil {
				size = info.Size()
			}

			displayName := strings.TrimSuffix(name, filepath.Ext(name))
			fullPath := filepath.Join(s.modelsDir, name)
			modelURL := "/models/" + url.PathEscape(name)

			models = append(models, ModelInfo{
				Name:     displayName,
				FileName: name,
				Path:     fullPath,
				URL:      modelURL,
				Size:     size,
			})
		}
	}

	log.Printf("[ModelService] Found %d models in %s", len(models), s.modelsDir)
	return models, nil
}

func (s *ModelService) ImportModel(ctx context.Context) ([]ModelInfo, error) {
	if ctx == nil {
		return nil, fmt.Errorf("wails context is not available")
	}

	selectedPath, err := wailsRuntime.OpenFileDialog(ctx, wailsRuntime.OpenDialogOptions{
		Title: "Import 3D VRM Model",
		Filters: []wailsRuntime.FileFilter{
			{
				DisplayName: "VRM 3D Models (*.vrm)",
				Pattern:     "*.vrm",
			},
		},
	})

	if err != nil {
		return nil, fmt.Errorf("error opening file dialog: %w", err)
	}

	if selectedPath == "" {
		return s.GetModels()
	}

	if !strings.HasSuffix(strings.ToLower(selectedPath), ".vrm") {
		return nil, fmt.Errorf("file must be .vrm format")
	}

	fileName := filepath.Base(selectedPath)
	destPath := filepath.Join(s.modelsDir, fileName)

	srcFile, err := os.Open(selectedPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read source model file: %w", err)
	}
	defer func() {
		_ = srcFile.Close()
	}()

	destFile, err := os.Create(destPath)
	if err != nil {
		return nil, fmt.Errorf("failed to create destination file in models folder: %w", err)
	}
	defer func() {
		_ = destFile.Close()
	}()

	if _, err := io.Copy(destFile, srcFile); err != nil {
		return nil, fmt.Errorf("failed to copy model file: %w", err)
	}

	log.Printf("[ModelService] Model '%s' successfully imported to %s", fileName, destPath)
	return s.GetModels()
}

func (s *ModelService) GetModelBase64(fileName string) (string, error) {
	cleanName := filepath.Base(fileName)
	if !strings.HasSuffix(strings.ToLower(cleanName), ".vrm") {
		cleanName += ".vrm"
	}

	filePath := filepath.Join(s.modelsDir, cleanName)
	data, err := os.ReadFile(filePath)
	if err != nil {
		return "", fmt.Errorf("failed to read model file %s: %w", cleanName, err)
	}

	return base64.StdEncoding.EncodeToString(data), nil
}

func (s *ModelService) DeleteModel(fileName string) error {
	cleanName := filepath.Base(fileName)
	if !strings.HasSuffix(strings.ToLower(cleanName), ".vrm") {
		return fmt.Errorf("file is not a .vrm model")
	}

	targetPath := filepath.Join(s.modelsDir, cleanName)
	if err := os.Remove(targetPath); err != nil {
		return fmt.Errorf("failed to delete model %s: %w", cleanName, err)
	}

	log.Printf("[ModelService] Model '%s' successfully deleted.", cleanName)
	return nil
}
