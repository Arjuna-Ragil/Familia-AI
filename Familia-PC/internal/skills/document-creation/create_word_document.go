package worddocument

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/helpers/workspace"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type CreateWordDocumentArgs struct {
	Filename string `json:"filename"` // Dont include extension
	Content  string `json:"content"`
}

func init() {
	helpers.RegisterTool("create_word_document", runCreateWordDocument)
}

func runCreateWordDocument(argumentsJSON string) string {
	var args CreateWordDocumentArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing document arguments: " + err.Error()
	}

	filename := strings.TrimSpace(args.Filename)
	if filename == "" {
		filename = "document"
	}
	filename = strings.TrimSuffix(filename, ".docx")
	filename = strings.TrimSuffix(filename, ".md")

	reqPayload := map[string]string{
		"filename": filename,
		"content":  args.Content,
	}
	reqBytes, err := json.Marshal(reqPayload)
	if err != nil {
		return "Error encoding request to document server: " + err.Error()
	}

	cfg := internal.GetConfig()
	serverURL := helpers.NormalizeURL(cfg.BaseServerURL, "http://localhost:8081")
	resp, err := http.Post(serverURL+"/api/word/convert", "application/json", bytes.NewBuffer(reqBytes))
	if err != nil {
		return "Error connecting to document server: " + err.Error()
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Sprintf("Document server returned error (%d): %s", resp.StatusCode, string(body))
	}

	docBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return "Error reading document response: " + err.Error()
	}

	targetDir, err := workspace.EnsureHomeDir()
	if err != nil {
		return "Error creating directory for documents: " + err.Error()
	}

	finalFileName := filename + ".docx"
	finalPath := filepath.Join(targetDir, finalFileName)

	if err := os.WriteFile(finalPath, docBytes, 0644); err != nil {
		return "Error saving document to file: " + err.Error()
	}

	if ctx := internal.AppCtx; ctx != nil {
		wailsRuntime.EventsEmit(ctx, "file_created", map[string]string{
			"fileName": finalFileName,
			"filePath": finalPath,
		})
	}

	return fmt.Sprintf("Document '%s' successfully created and saved at: %s", finalFileName, finalPath)
}
