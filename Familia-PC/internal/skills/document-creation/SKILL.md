---
name: document-creation
description: Create styled Microsoft Word (.docx) documents saved to Documents/Familia.
enabled: true
---
# Word Document Creation SOP

## Files in This Skill
- `create_word_document.go` — generates and saves a formatted `.docx` file (`filename`, `content` in HTML/Markdown) via `call_tool`

## Operational Rules
1. Use clean Markdown or structured HTML inside `content` so headings, lists, and tables render neatly.
2. Provide a descriptive `filename` without extension (`.docx` is appended automatically).
3. Files are saved to `Documents/Familia` and surfaced as a clickable download chip in chat.
