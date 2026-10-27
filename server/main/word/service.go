package word

import (
	"bytes"
	"context"
	"fmt"
	"log"
	"os"
	"os/exec"
	"strings"
	"time"
)

type WordService struct{}

func NewWordService() *WordService {
	return &WordService{}
}

func (s *WordService) ConvertMarkdownToDocx(ctx context.Context, markdown string) ([]byte, error) {
	ctxTimeout, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()

	tmpFile, err := os.CreateTemp("", "doc-*.docx")
	if err != nil {
		return nil, fmt.Errorf("failed to create temporary docx file: %w", err)
	}
	tmpFilePath := tmpFile.Name()
	err = tmpFile.Close()
	if err != nil {
		return nil, fmt.Errorf("failed to close temporary docx file: %w", err)
	}
	defer func(){
		err := os.Remove(tmpFilePath)
		if err != nil {
			log.Printf("failed to remove temporary docx file: %v", err)
		}
	}()

	cmd := exec.CommandContext(ctxTimeout, "pandoc", "-f", "markdown", "-t", "docx", "-o", tmpFilePath)
	cmd.Stdin = strings.NewReader(markdown)

	var stderr bytes.Buffer
	cmd.Stderr = &stderr

	if err := cmd.Run(); err != nil {
		errMsg := strings.TrimSpace(stderr.String())
		if errMsg != "" {
			return nil, fmt.Errorf("pandoc execution failed: %s (%w)", errMsg, err)
		}
		return nil, fmt.Errorf("pandoc execution failed: %w", err)
	}

	docxBytes, err := os.ReadFile(tmpFilePath)
	if err != nil {
		return nil, fmt.Errorf("failed to read generated docx file: %w", err)
	}

	return docxBytes, nil
}
