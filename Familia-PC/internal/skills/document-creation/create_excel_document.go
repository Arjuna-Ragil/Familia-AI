package worddocument

import (
	"Familia/internal/helpers"
	"Familia/internal/helpers/docgen"
	"Familia/internal/helpers/workspace"
	"encoding/json"
	"fmt"
)

type CreateExcelDocumentArgs struct {
	Filename  string                  `json:"filename"`             // Output filename without extension (.xlsx appended automatically)
	Sheets    []docgen.ExcelSheetSpec `json:"sheets,omitempty"`     // Multi-sheet list: [{"name":"Summary","headers":[...],"rows":[[...]]}]
	SheetName string                  `json:"sheet_name,omitempty"` // Shortcut tab name for single-sheet workbooks
	Headers   []any                   `json:"headers,omitempty"`    // Shortcut header row for single-sheet workbooks
	Rows      [][]any                 `json:"rows,omitempty"`       // Shortcut data rows (numbers, text, booleans, or Excel formulas starting with '=')
}

func init() {
	helpers.RegisterTool("create_excel_document", runCreateExcelDocument)
}

func runCreateExcelDocument(argumentsJSON string) string {
	var args CreateExcelDocumentArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing create_excel_document arguments: " + err.Error()
	}

	xlsxBytes, err := docgen.BuildXlsxBytes(docgen.ExcelWorkbookSpec{
		Sheets:    args.Sheets,
		SheetName: args.SheetName,
		Headers:   args.Headers,
		Rows:      args.Rows,
	})
	if err != nil {
		return "Error generating Excel workbook: " + err.Error()
	}

	targetDir, err := workspace.EnsureHomeDir()
	if err != nil {
		return "Error creating directory for documents: " + err.Error()
	}

	finalFileName, finalPath, err := saveAndNotifyDocument(targetDir, args.Filename, "spreadsheet", ".xlsx", xlsxBytes)
	if err != nil {
		return "Error saving Excel file: " + err.Error()
	}

	return fmt.Sprintf("Excel workbook '%s' successfully created locally and saved at: %s", finalFileName, finalPath)
}
