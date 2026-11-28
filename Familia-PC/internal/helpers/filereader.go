package helpers

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"encoding/xml"
	"fmt"
	"io"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/ledongthuc/pdf"
	"github.com/xuri/excelize/v2"
)

var pptxSlideNumRe = regexp.MustCompile(`^ppt/slides/slide(\d+)\.xml$`)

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
	case ".pptx":
		extracted, err = extractTextFromPptx(fileBytes)
		if err != nil {
			return "", fmt.Errorf("failed to parse PowerPoint (.pptx) file: %w", err)
		}
	case ".xlsx":
		extracted, err = extractTextFromXlsx(fileBytes, maxChars)
		if err != nil {
			return "", fmt.Errorf("failed to parse Excel (.xlsx) file: %w", err)
		}
	case ".ppt", ".xls":
		return "", fmt.Errorf("legacy binary '%s' format is not supported; please convert to %sx", ext, ext)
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

func extractXMLParagraphText(r io.Reader, textTagOnly bool) (string, error) {
	decoder := xml.NewDecoder(r)
	var sb strings.Builder
	inParagraph := false
	textTagDepth := 0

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
			case "t":
				textTagDepth++
			}
		case xml.EndElement:
			switch elem.Name.Local {
			case "p":
				sb.WriteString("\n")
			case "t":
				if textTagDepth > 0 {
					textTagDepth--
				}
			}
		case xml.CharData:
			if !textTagOnly || textTagDepth > 0 {
				sb.Write(elem)
			}
		}
	}

	return sb.String(), nil
}

func extractTextFromDocx(data []byte) (string, error) {
	reader, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", err
	}

	for _, f := range reader.File {
		if f.Name == "word/document.xml" {
			rc, err := f.Open()
			if err != nil {
				return "", err
			}
			defer func() { _ = rc.Close() }()
			return extractXMLParagraphText(rc, false)
		}
	}
	return "", fmt.Errorf("word/document.xml not found in .docx archive")
}

func extractTextFromPptx(data []byte) (string, error) {
	reader, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", err
	}

	type slideEntry struct {
		num  int
		file *zip.File
	}
	var slides []slideEntry
	zipFiles := make(map[string]*zip.File, len(reader.File))

	for _, f := range reader.File {
		cleanName := strings.TrimPrefix(path.Clean(strings.ReplaceAll(f.Name, "\\", "/")), "/")
		zipFiles[cleanName] = f
		if m := pptxSlideNumRe.FindStringSubmatch(cleanName); len(m) == 2 {
			num, _ := strconv.Atoi(m[1])
			slides = append(slides, slideEntry{num: num, file: f})
		}
	}

	if len(slides) == 0 {
		return "", fmt.Errorf("no slide XML files found in .pptx archive")
	}

	sort.Slice(slides, func(i, j int) bool {
		return slides[i].num < slides[j].num
	})

	var sb strings.Builder
	for _, s := range slides {
		slideText, err := readZipXMLText(s.file, true)
		if err != nil {
			return "", err
		}
		notesText := extractSlideNotesText(s.num, zipFiles)

		slideTrimmed := strings.TrimSpace(slideText)
		notesTrimmed := strings.TrimSpace(notesText)
		if slideTrimmed == "" && notesTrimmed == "" {
			continue
		}

		if sb.Len() > 0 {
			sb.WriteString("\n\n")
		}
		fmt.Fprintf(&sb, "--- Slide %d ---\n", s.num)
		if slideTrimmed != "" {
			sb.WriteString(slideTrimmed)
		} else {
			sb.WriteString("(no slide body text)")
		}
		if notesTrimmed != "" {
			sb.WriteString("\n[Notes]\n")
			sb.WriteString(notesTrimmed)
		}
	}

	return sb.String(), nil
}

func readZipXMLText(f *zip.File, textTagOnly bool) (string, error) {
	rc, err := f.Open()
	if err != nil {
		return "", err
	}
	defer func() { _ = rc.Close() }()
	return extractXMLParagraphText(rc, textTagOnly)
}

type pptxRelationships struct {
	Relationships []struct {
		Type   string `xml:"Type,attr"`
		Target string `xml:"Target,attr"`
	} `xml:"Relationship"`
}

func extractSlideNotesText(slideNum int, zipFiles map[string]*zip.File) string {
	relsPath := fmt.Sprintf("ppt/slides/_rels/slide%d.xml.rels", slideNum)
	relsFile, ok := zipFiles[relsPath]
	if !ok {
		return ""
	}
	rc, err := relsFile.Open()
	if err != nil {
		return ""
	}
	defer func() { _ = rc.Close() }()

	var rels pptxRelationships
	if err := xml.NewDecoder(rc).Decode(&rels); err != nil {
		return ""
	}
	for _, rel := range rels.Relationships {
		if !strings.HasSuffix(rel.Type, "/notesSlide") || rel.Target == "" {
			continue
		}
		target := strings.TrimPrefix(path.Clean(path.Join("ppt/slides", rel.Target)), "/")
		if nf, exists := zipFiles[target]; exists {
			if txt, err := readZipXMLText(nf, true); err == nil {
				return txt
			}
		}
	}
	return ""
}

func extractTextFromXlsx(data []byte, maxChars int) (string, error) {
	f, err := excelize.OpenReader(bytes.NewReader(data))
	if err != nil {
		return "", err
	}
	defer func() { _ = f.Close() }()

	sheets := f.GetSheetList()
	if len(sheets) == 0 {
		return "", fmt.Errorf("no worksheets found in .xlsx file")
	}

	budget := maxChars
	if budget > 0 {
		budget += 1024
	}

	var sb strings.Builder
	for _, sheet := range sheets {
		if sb.Len() > 0 {
			sb.WriteString("\n\n")
		}
		fmt.Fprintf(&sb, "[Sheet: %s]\n", sheet)

		rows, err := f.Rows(sheet)
		if err != nil {
			fmt.Fprintf(&sb, "(error reading sheet: %v)\n", err)
			continue
		}

		nonEmptyRows := 0
		for rows.Next() {
			cols, rowErr := rows.Columns()
			if rowErr != nil {
				break
			}
			for len(cols) > 0 && strings.TrimSpace(cols[len(cols)-1]) == "" {
				cols = cols[:len(cols)-1]
			}
			if len(cols) == 0 {
				continue
			}

			for i := range cols {
				cell := strings.ReplaceAll(cols[i], "\r\n", " ")
				cell = strings.ReplaceAll(cell, "\n", " ")
				cols[i] = strings.TrimSpace(cell)
			}

			sb.WriteString(strings.Join(cols, " | "))
			sb.WriteByte('\n')
			nonEmptyRows++

			if budget > 0 && sb.Len() >= budget {
				break
			}
		}
		_ = rows.Close()

		if nonEmptyRows == 0 {
			sb.WriteString("(empty sheet)\n")
		}
		if budget > 0 && sb.Len() >= budget {
			break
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
