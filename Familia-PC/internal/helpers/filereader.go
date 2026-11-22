package helpers

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"encoding/xml"
	"fmt"
	"io"
	"path/filepath"
	"strings"

	"github.com/ledongthuc/pdf"
)

// Note: only .docx, .pdf, or plain-text file. Future format will be added later.

func ExtractDocumentText(base64Data, fileName string, maxChars int) (string, error) {
	if base64Data == "" {
		return "", fmt.Errorf("empty document data")
	}
	if idx := strings.Index(base64Data, ","); idx != -1 {
		base64Data = base64Data[idx+1:]
	}
	fileBytes, err := base64.StdEncoding.DecodeString(base64Data)
	if err != nil {
		return "", fmt.Errorf("failed to decode base64 document: %w", err)
	}
	return ExtractDocumentBytesText(fileBytes, fileName, maxChars)
}

func ExtractDocumentBytesText(fileBytes []byte, fileName string, maxChars int) (string, error) {
	ext := strings.ToLower(filepath.Ext(fileName))
	var extracted string
	var err error

	switch ext {
	case ".docx":
		extracted, err = extractTextFromDocx(fileBytes)
		if err != nil {
			return "", fmt.Errorf("failed to parse Word (.docx) file: %w", err)
		}
	case ".pdf":
		extracted, err = extractTextFromPdf(fileBytes)
		if err != nil {
			return "", fmt.Errorf("failed to parse PDF file: %w", err)
		}
	default:
		extracted = string(fileBytes)
	}

	extracted = strings.TrimSpace(extracted)
	if extracted == "" {
		return "", fmt.Errorf("document '%s' is empty", fileName)
	}

	if maxChars > 0 && len(extracted) > maxChars {
		extracted = extracted[:maxChars] + fmt.Sprintf(
			"\n\n[Note: Document '%s' is too long. Only show the first %d characters]",
			fileName, maxChars,
		)
	}

	return extracted, nil
}

func extractTextFromDocx(data []byte) (string, error) {
	reader, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", err
	}

	var docXmlFile *zip.File
	for _, f := range reader.File {
		if f.Name == "word/document.xml" {
			docXmlFile = f
			break
		}
	}
	if docXmlFile == nil {
		return "", fmt.Errorf("word/document.xml not found in .docx archive")
	}

	rc, err := docXmlFile.Open()
	if err != nil {
		return "", err
	}
	defer func() {
		_ = rc.Close()
	}()

	decoder := xml.NewDecoder(rc)
	var sb strings.Builder
	inParagraph := false
	for {
		token, err := decoder.Token()
		if err != nil {
			if err == io.EOF {
				break
			}
			return "", err
		}
		switch elem := token.(type) {
		case xml.StartElement:
			switch elem.Name.Local {
			case "p":
				if inParagraph && sb.Len() > 0 {
					sb.WriteString("\n")
				}
				inParagraph = true
			case "br":
				sb.WriteString("\n")
			case "tab":
				sb.WriteString("\t")
			case "tc":
				sb.WriteString(" ")
			}
		case xml.EndElement:
			if elem.Name.Local == "p" {
				sb.WriteString("\n")
			}
		case xml.CharData:
			sb.Write(elem)
		}
	}

	return sb.String(), nil
}

func extractTextFromPdf(data []byte) (string, error) {
	pdfReader, err := pdf.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", err
	}

	plainTextReader, err := pdfReader.GetPlainText()
	if err == nil && plainTextReader != nil {
		var buf bytes.Buffer
		if _, err := buf.ReadFrom(plainTextReader); err == nil && buf.Len() > 0 {
			return buf.String(), nil
		}
	}

	var sb strings.Builder
	numPages := pdfReader.NumPage()
	for i := 1; i <= numPages; i++ {
		page := pdfReader.Page(i)
		if page.V.IsNull() {
			continue
		}
		text, err := page.GetPlainText(nil)
		if err == nil && text != "" {
			sb.WriteString(text)
			sb.WriteString("\n")
		}
	}

	return sb.String(), nil
}
