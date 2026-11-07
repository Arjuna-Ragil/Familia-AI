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
	// 1. Cek folder models di working directory saat ini
	if info, err := os.Stat("models"); err == nil && info.IsDir() {
		abs, _ := filepath.Abs("models")
		return abs
	}

	// 2. Cek folder models relatif terhadap file executable
	if exePath, err := os.Executable(); err == nil {
		exeDir := filepath.Dir(exePath)
		candidate := filepath.Join(exeDir, "models")
		if info, err := os.Stat(candidate); err == nil && info.IsDir() {
			return candidate
		}

		// Cek jika executable berjalan di dalam build/bin
		parentCandidate := filepath.Join(exeDir, "..", "..", "models")
		if info, err := os.Stat(parentCandidate); err == nil && info.IsDir() {
			abs, _ := filepath.Abs(parentCandidate)
			return abs
		}
	}

	// Fallback: buat folder models di CWD
	_ = os.MkdirAll("models", 0755)
	abs, _ := filepath.Abs("models")
	return abs
}

func NewModelService() *ModelService {
	dir := resolveModelsDir()
	log.Printf("[ModelService] Menggunakan direktori models: %s", dir)
	return &ModelService{
		modelsDir: dir,
	}
}

// ServeHTTP menyajikan file model .vrm via HTTP route /models/{filename}
func (s *ModelService) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if strings.HasPrefix(r.URL.Path, "/models/") {
		fileName := strings.TrimPrefix(r.URL.Path, "/models/")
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

// GetModels membaca seluruh file .vrm yang tersimpan di direktori models.
func (s *ModelService) GetModels() ([]ModelInfo, error) {
	if err := os.MkdirAll(s.modelsDir, 0755); err != nil {
		return nil, err
	}

	entries, err := os.ReadDir(s.modelsDir)
	if err != nil {
		return nil, fmt.Errorf("gagal membaca direktori models: %w", err)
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
			// URL diakses oleh browser melalui /models/{filename}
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

	log.Printf("[ModelService] Ditemukan %d model di %s", len(models), s.modelsDir)
	return models, nil
}

// ImportModel membuka Native File Dialog Windows, menyalin file .vrm ke folder models,
// dan mengembalikan daftar model yang sudah diperbarui.
func (s *ModelService) ImportModel(ctx context.Context) ([]ModelInfo, error) {
	if ctx == nil {
		return nil, fmt.Errorf("context Wails belum tersedia")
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
		return nil, fmt.Errorf("error membuka dialog file: %w", err)
	}

	if selectedPath == "" {
		// User membatalkan pemilihan file
		return s.GetModels()
	}

	if !strings.HasSuffix(strings.ToLower(selectedPath), ".vrm") {
		return nil, fmt.Errorf("file harus berformat .vrm")
	}

	fileName := filepath.Base(selectedPath)
	destPath := filepath.Join(s.modelsDir, fileName)

	// Baca file sumber
	srcFile, err := os.Open(selectedPath)
	if err != nil {
		return nil, fmt.Errorf("gagal membaca file model sumber: %w", err)
	}
	defer func() {
		_ = srcFile.Close()
	}()

	// Tulis file tujuan
	destFile, err := os.Create(destPath)
	if err != nil {
		return nil, fmt.Errorf("gagal membuat file tujuan di folder models: %w", err)
	}
	defer func() {
		_ = destFile.Close()
	}()

	if _, err := io.Copy(destFile, srcFile); err != nil {
		return nil, fmt.Errorf("gagal menyalin file model: %w", err)
	}

	log.Printf("[ModelService] Model '%s' berhasil di-import ke %s", fileName, destPath)
	return s.GetModels()
}

// GetModelBase64 membaca file model .vrm dan mengembalikannya dalam bentuk base64 string
// untuk dimuat dengan aman oleh browser sebagai Blob URL (menghindari error 404 HTML pada Vite dev server).
func (s *ModelService) GetModelBase64(fileName string) (string, error) {
	cleanName := filepath.Base(fileName)
	if !strings.HasSuffix(strings.ToLower(cleanName), ".vrm") {
		cleanName += ".vrm"
	}

	filePath := filepath.Join(s.modelsDir, cleanName)
	data, err := os.ReadFile(filePath)
	if err != nil {
		return "", fmt.Errorf("gagal membaca file model %s: %w", cleanName, err)
	}

	return base64.StdEncoding.EncodeToString(data), nil
}

// DeleteModel menghapus model dari folder models.
func (s *ModelService) DeleteModel(fileName string) error {
	cleanName := filepath.Base(fileName)
	if !strings.HasSuffix(strings.ToLower(cleanName), ".vrm") {
		return fmt.Errorf("file bukan model .vrm")
	}

	targetPath := filepath.Join(s.modelsDir, cleanName)
	if err := os.Remove(targetPath); err != nil {
		return fmt.Errorf("gagal menghapus model %s: %w", cleanName, err)
	}

	log.Printf("[ModelService] Model '%s' berhasil dihapus.", cleanName)
	return nil
}
