package services

import (
	"context"
	"encoding/base64"
	"fmt"
	"io"
	"log"
	"mime"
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

type assetSpec struct {
	subDir        string
	exts          []string
	urlPrefix     string
	dialogTitle   string
	filterName    string
	filterPattern string
	defaultExt    string
}

var (
	vrmAssetSpec = assetSpec{
		subDir:        "",
		exts:          []string{".vrm"},
		urlPrefix:     "/models/",
		dialogTitle:   "Import 3D VRM Model",
		filterName:    "VRM 3D Models (*.vrm)",
		filterPattern: "*.vrm",
		defaultExt:    ".vrm",
	}
	imageAssetSpec = assetSpec{
		subDir:        "images",
		exts:          []string{".png", ".webp", ".jpg", ".jpeg", ".gif"},
		urlPrefix:     "/models/images/",
		dialogTitle:   "Import 2D Character Image",
		filterName:    "Images (*.png;*.webp;*.jpg;*.jpeg;*.gif)",
		filterPattern: "*.png;*.webp;*.jpg;*.jpeg;*.gif",
	}
)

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

func (s *ModelService) targetDir(spec assetSpec) string {
	if spec.subDir == "" {
		return s.modelsDir
	}
	return filepath.Join(s.modelsDir, spec.subDir)
}

func hasAllowedExt(name string, exts []string) bool {
	lower := strings.ToLower(name)
	for _, ext := range exts {
		if strings.HasSuffix(lower, ext) {
			return true
		}
	}
	return false
}

func (s *ModelService) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if after, ok := strings.CutPrefix(r.URL.Path, "/models/"); ok {
		relReq := after
		if unescaped, err := url.PathUnescape(relReq); err == nil {
			relReq = unescaped
		}

		cleaned := filepath.Clean(filepath.FromSlash(relReq))
		filePath := filepath.Join(s.modelsDir, cleaned)
		relCheck, relErr := filepath.Rel(s.modelsDir, filePath)
		if relErr == nil && relCheck != "." && !strings.HasPrefix(relCheck, "..") {
			if info, err := os.Stat(filePath); err == nil && !info.IsDir() {
				contentType := mime.TypeByExtension(filepath.Ext(filePath))
				if contentType == "" {
					contentType = "application/octet-stream"
				}
				w.Header().Set("Content-Type", contentType)
				http.ServeFile(w, r, filePath)
				return
			}
		}
	}
	http.NotFound(w, r)
}

func (s *ModelService) listAssets(spec assetSpec) ([]ModelInfo, error) {
	dir := s.targetDir(spec)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, err
	}

	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("failed to read %s directory: %w", dir, err)
	}

	var items []ModelInfo
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}

		name := entry.Name()
		if !hasAllowedExt(name, spec.exts) {
			continue
		}

		info, err := entry.Info()
		size := int64(0)
		if err == nil {
			size = info.Size()
		}

		items = append(items, ModelInfo{
			Name:     strings.TrimSuffix(name, filepath.Ext(name)),
			FileName: name,
			Path:     filepath.Join(dir, name),
			URL:      spec.urlPrefix + url.PathEscape(name),
			Size:     size,
		})
	}

	return items, nil
}

func (s *ModelService) importAsset(ctx context.Context, spec assetSpec) ([]ModelInfo, error) {
	if ctx == nil {
		return nil, fmt.Errorf("wails context is not available")
	}

	selectedPath, err := wailsRuntime.OpenFileDialog(ctx, wailsRuntime.OpenDialogOptions{
		Title: spec.dialogTitle,
		Filters: []wailsRuntime.FileFilter{
			{
				DisplayName: spec.filterName,
				Pattern:     spec.filterPattern,
			},
		},
	})
	if err != nil {
		return nil, fmt.Errorf("error opening file dialog: %w", err)
	}

	if selectedPath == "" {
		return s.listAssets(spec)
	}

	if !hasAllowedExt(selectedPath, spec.exts) {
		return nil, fmt.Errorf("file must match supported format (%s)", strings.Join(spec.exts, ", "))
	}

	dir := s.targetDir(spec)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, err
	}

	fileName := filepath.Base(selectedPath)
	destPath := filepath.Join(dir, fileName)

	srcFile, err := os.Open(selectedPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read source file: %w", err)
	}
	defer func() {
		_ = srcFile.Close()
	}()

	destFile, err := os.Create(destPath)
	if err != nil {
		return nil, fmt.Errorf("failed to create destination file: %w", err)
	}
	defer func() {
		_ = destFile.Close()
	}()

	if _, err := io.Copy(destFile, srcFile); err != nil {
		return nil, fmt.Errorf("failed to copy file: %w", err)
	}

	log.Printf("[ModelService] Asset '%s' imported to %s", fileName, destPath)
	return s.listAssets(spec)
}

func (s *ModelService) getAssetBase64(spec assetSpec, fileName string) (string, error) {
	cleanName := filepath.Base(fileName)
	if spec.defaultExt != "" && !strings.HasSuffix(strings.ToLower(cleanName), spec.defaultExt) {
		cleanName += spec.defaultExt
	}
	if !hasAllowedExt(cleanName, spec.exts) {
		return "", fmt.Errorf("unsupported file format: %s", cleanName)
	}

	filePath := filepath.Join(s.targetDir(spec), cleanName)
	data, err := os.ReadFile(filePath)
	if err != nil {
		return "", fmt.Errorf("failed to read file %s: %w", cleanName, err)
	}
	return base64.StdEncoding.EncodeToString(data), nil
}

func (s *ModelService) deleteAsset(spec assetSpec, fileName string) error {
	cleanName := filepath.Base(fileName)
	if !hasAllowedExt(cleanName, spec.exts) {
		return fmt.Errorf("unsupported file format: %s", cleanName)
	}

	targetPath := filepath.Join(s.targetDir(spec), cleanName)
	if err := os.Remove(targetPath); err != nil {
		return fmt.Errorf("failed to delete %s: %w", cleanName, err)
	}

	log.Printf("[ModelService] Asset '%s' deleted.", cleanName)
	return nil
}

func (s *ModelService) GetModels() ([]ModelInfo, error) {
	models, err := s.listAssets(vrmAssetSpec)
	if err == nil {
		log.Printf("[ModelService] Found %d models in %s", len(models), s.modelsDir)
	}
	return models, err
}

func (s *ModelService) ImportModel(ctx context.Context) ([]ModelInfo, error) {
	return s.importAsset(ctx, vrmAssetSpec)
}

func (s *ModelService) GetModelBase64(fileName string) (string, error) {
	return s.getAssetBase64(vrmAssetSpec, fileName)
}

func (s *ModelService) DeleteModel(fileName string) error {
	return s.deleteAsset(vrmAssetSpec, fileName)
}

func (s *ModelService) GetImages() ([]ModelInfo, error) {
	return s.listAssets(imageAssetSpec)
}

func (s *ModelService) ImportImage(ctx context.Context) ([]ModelInfo, error) {
	return s.importAsset(ctx, imageAssetSpec)
}

func (s *ModelService) GetImageBase64(fileName string) (string, error) {
	return s.getAssetBase64(imageAssetSpec, fileName)
}

func (s *ModelService) DeleteImage(fileName string) error {
	return s.deleteAsset(imageAssetSpec, fileName)
}
