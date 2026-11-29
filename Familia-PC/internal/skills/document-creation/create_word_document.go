package worddocument

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/helpers/docgen"
	"Familia/internal/helpers/workspace"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type CreateWordDocumentArgs struct {
	Filename string `json:"filename"` // Output filename without extension (.docx appended automatically)
	Content  string `json:"content"`  // Document body in clean Markdown (headings, lists, tables, bold/italic) or basic HTML
}

func init() {
	helpers.RegisterTool("create_word_document", runCreateWordDocument)
}

func saveAndNotifyDocument(targetDir, rawFilename, fallback, ext string, fileBytes []byte) (string, string, error) {
	finalFileName := docgen.SanitizeDocumentFilename(rawFilename, fallback, ext)
	finalPath := filepath.Join(targetDir, finalFileName)
	if err := os.WriteFile(finalPath, fileBytes, 0644); err != nil {
		return "", "", err
	}

	if ctx := internal.AppCtx; ctx != nil {
		wailsRuntime.EventsEmit(ctx, "file_created", map[string]string{
			"fileName": finalFileName,
			"filePath": finalPath,
		})
	}
	return finalFileName, finalPath, nil
}

func runCreateWordDocument(argumentsJSON string) string {
	var args CreateWordDocumentArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing document arguments: " + err.Error()
	}
	if strings.TrimSpace(args.Content) == "" {
		return "Error: 'content' is required for create_word_document."
	}

	docBytes, err := docgen.BuildDocxBytes(args.Content)
	if err != nil {
		return "Error generating Word document: " + err.Error()
	}

	targetDir, err := workspace.EnsureHomeDir()
	if err != nil {
		return "Error creating directory for documents: " + err.Error()
	}

	finalFileName, finalPath, err := saveAndNotifyDocument(targetDir, args.Filename, "document", ".docx", docBytes)
	if err != nil {
		return "Error saving document to file: " + err.Error()
	}

	return fmt.Sprintf("Document '%s' successfully created locally and saved at: %s", finalFileName, finalPath)
}
