---
name: document-creation
description: Create formatted Microsoft Word (.docx) documents and multi-sheet Excel (.xlsx) spreadsheets locally in Documents/Familia.
keywords: word, docx, excel, xlsx, spreadsheet, document, dokumen, laporan, report, budget, tabel, table, buat file
enabled: true
---
# Local Word & Excel Document Creation SOP

All documents are generated 100% locally (no external server required), saved inside `Documents/Familia/`, and surfaced in chat as a clickable file card.

## Files in This Skill
- `create_word_document.go` — generates a formatted `.docx` file (`filename`, `content`)
- `create_excel_document.go` — generates a styled `.xlsx` workbook (`filename`, `sheets` or `sheet_name`/`headers`/`rows`)

## When to Use Which Tool
- Use **`create_word_document`** for letters, reports, essays, meeting notes, proposals, and narrative guides.
- Use **`create_excel_document`** for budgets, schedules, trackers, financial tables, invoices, or tabular datasets that benefit from columns and Excel formulas.

## Word (`.docx`) Guidelines (`create_word_document`)
1. Write clean Markdown (or basic HTML) in `content`. Supported elements:
   - Headings: `# Title`, `## Section`, `### Subsection`
   - Inline styling: `**bold**`, `*italic*`, `` `inline code` ``, `[label](url)`
   - Lists: `- bullet` / `* bullet` and `1. numbered` (including nested sub-items)
   - Tables: standard Markdown tables (`| Col A | Col B |` with `| --- | --- |` separator)
   - Blockquotes (`> quote`), code blocks (` ``` `), and dividers (`---`)
2. Provide a descriptive `filename` without extension (`.docx` is added automatically).

## Excel (`.xlsx`) Guidelines (`create_excel_document`)
1. Pass raw JSON numbers (e.g. `150000` instead of `"150000"`) so Excel treats numeric columns properly.
2. Any string starting with `=` (e.g. `"=SUM(C2:C5)"`, `"=AVERAGE(B2:B10)"`) is written as a real Excel formula.
3. For multi-sheet workbooks, pass `sheets`:
   ```json
   {
     "filename": "monthly_budget",
     "sheets": [
       {
         "name": "Expenses",
         "headers": ["Item", "Qty", "Price", "Subtotal"],
         "rows": [
           ["Cloud API", 1, 150000, "=B2*C2"],
           ["Domain", 1, 200000, "=B3*C3"],
           ["Total", "", "", "=SUM(D2:D3)"]
         ]
       }
     ]
   }
   ```
4. For simple 1-sheet spreadsheets, you may also pass `sheet_name`, `headers`, and `rows` directly at the top level.
