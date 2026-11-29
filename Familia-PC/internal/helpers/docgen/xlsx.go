package docgen

import (
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/xuri/excelize/v2"
)

type ExcelSheetSpec struct {
	Name    string  `json:"name"`
	Headers []any   `json:"headers,omitempty"`
	Rows    [][]any `json:"rows"`
}

type ExcelWorkbookSpec struct {
	Sheets    []ExcelSheetSpec `json:"sheets,omitempty"`
	SheetName string           `json:"sheet_name,omitempty"`
	Headers   []any            `json:"headers,omitempty"`
	Rows      [][]any          `json:"rows,omitempty"`
}

func sanitizeSheetName(raw string, used map[string]bool, fallbackIdx int) string {
	clean := strings.TrimSpace(raw)
	replacer := strings.NewReplacer("[", "", "]", "", "*", "", "?", "", ":", "", "/", "-", "\\", "-")
	clean = strings.TrimSpace(replacer.Replace(clean))
	if clean == "" {
		clean = fmt.Sprintf("Sheet%d", fallbackIdx+1)
	}
	if runes := []rune(clean); len(runes) > 31 {
		clean = strings.TrimSpace(string(runes[:31]))
	}

	candidate := clean
	for suffix := 2; used[strings.ToLower(candidate)]; suffix++ {
		tag := fmt.Sprintf(" (%d)", suffix)
		maxStem := 31 - len([]rune(tag))
		stem := clean
		if runes := []rune(stem); len(runes) > maxStem {
			stem = string(runes[:maxStem])
		}
		candidate = stem + tag
	}
	used[strings.ToLower(candidate)] = true
	return candidate
}

func resolveSheets(spec ExcelWorkbookSpec) ([]ExcelSheetSpec, error) {
	if len(spec.Sheets) > 0 {
		return spec.Sheets, nil
	}
	if len(spec.Headers) > 0 || len(spec.Rows) > 0 {
		return []ExcelSheetSpec{{
			Name:    spec.SheetName,
			Headers: spec.Headers,
			Rows:    spec.Rows,
		}}, nil
	}
	return nil, fmt.Errorf("no sheets, headers, or rows provided")
}

// BuildXlsxBytes generates a formatted multi-sheet Excel (.xlsx) workbook using excelize.
func BuildXlsxBytes(spec ExcelWorkbookSpec) ([]byte, error) {
	sheets, err := resolveSheets(spec)
	if err != nil {
		return nil, err
	}

	f := excelize.NewFile()
	defer func() {
		_ = f.Close()
	}()

	headerStyle, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Size: 11, Color: "#111827"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"#E2E8F0"}, Pattern: 1},
		Alignment: &excelize.Alignment{Vertical: "center", Horizontal: "left", WrapText: true},
		Border: []excelize.Border{
			{Type: "left", Color: "#CBD5E1", Style: 1},
			{Type: "top", Color: "#CBD5E1", Style: 1},
			{Type: "right", Color: "#CBD5E1", Style: 1},
			{Type: "bottom", Color: "#CBD5E1", Style: 1},
		},
	})
	if err != nil {
		return nil, err
	}

	cellStyle, err := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Size: 11, Color: "#1F2937"},
		Alignment: &excelize.Alignment{Vertical: "center", WrapText: true},
		Border: []excelize.Border{
			{Type: "left", Color: "#E2E8F0", Style: 1},
			{Type: "top", Color: "#E2E8F0", Style: 1},
			{Type: "right", Color: "#E2E8F0", Style: 1},
			{Type: "bottom", Color: "#E2E8F0", Style: 1},
		},
	})
	if err != nil {
		return nil, err
	}

	usedNames := make(map[string]bool)
	defaultSheet := f.GetSheetName(0)
	firstReplaced := false

	for idx, sheet := range sheets {
		sheetName := sanitizeSheetName(sheet.Name, usedNames, idx)
		if idx == 0 && defaultSheet != "" {
			if err := f.SetSheetName(defaultSheet, sheetName); err != nil {
				return nil, err
			}
			firstReplaced = true
		} else {
			if _, err := f.NewSheet(sheetName); err != nil {
				return nil, err
			}
		}

		colWidths := make(map[int]int)
		trackWidth := func(colIdx int, val any) {
			s := fmt.Sprint(val)
			maxLine := 0
			for _, line := range strings.Split(s, "\n") {
				if l := utf8.RuneCountInString(line); l > maxLine {
					maxLine = l
				}
			}
			if strings.HasPrefix(strings.TrimSpace(s), "=") && maxLine > 16 {
				maxLine = 14 // Formulas usually evaluate shorter than raw formula text
			}
			if maxLine > colWidths[colIdx] {
				colWidths[colIdx] = maxLine
			}
		}

		writeCell := func(colIdx, rowNum int, val any, styleID int) error {
			cellRef, err := excelize.CoordinatesToCellName(colIdx+1, rowNum)
			if err != nil {
				return err
			}
			if val == nil {
				_ = f.SetCellStyle(sheetName, cellRef, cellRef, styleID)
				return nil
			}
			if s, ok := val.(string); ok && strings.HasPrefix(strings.TrimSpace(s), "=") {
				if err := f.SetCellFormula(sheetName, cellRef, strings.TrimSpace(s)); err != nil {
					return err
				}
			} else {
				if err := f.SetCellValue(sheetName, cellRef, val); err != nil {
					return err
				}
			}
			trackWidth(colIdx, val)
			return f.SetCellStyle(sheetName, cellRef, cellRef, styleID)
		}

		rowOffset := 1
		if len(sheet.Headers) > 0 {
			for cIdx, hVal := range sheet.Headers {
				if err := writeCell(cIdx, 1, hVal, headerStyle); err != nil {
					return nil, err
				}
			}
			_ = f.SetRowHeight(sheetName, 1, 22)
			_ = f.SetPanes(sheetName, &excelize.Panes{
				Freeze:      true,
				YSplit:      1,
				TopLeftCell: "A2",
				ActivePane:  "bottomLeft",
			})
			rowOffset = 2
		}

		for rIdx, row := range sheet.Rows {
			excelRow := rowOffset + rIdx
			for cIdx, val := range row {
				if err := writeCell(cIdx, excelRow, val, cellStyle); err != nil {
					return nil, err
				}
			}
		}

		for cIdx, maxLen := range colWidths {
			colName, err := excelize.ColumnNumberToName(cIdx + 1)
			if err != nil {
				continue
			}
			w := float64(maxLen) + 4
			if w < 10 {
				w = 10
			}
			if w > 50 {
				w = 50
			}
			_ = f.SetColWidth(sheetName, colName, colName, w)
		}
	}

	if !firstReplaced && defaultSheet != "" && !usedNames[strings.ToLower(defaultSheet)] {
		_ = f.DeleteSheet(defaultSheet)
	}

	buf, err := f.WriteToBuffer()
	if err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}
