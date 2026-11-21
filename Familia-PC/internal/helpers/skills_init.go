package helpers

import (
	"log"
	"os"
	"path/filepath"
)

const defaultWorkspaceCodingSkillMD = `---
name: workspace-coding
description: Mandatory SOP and tools for browsing, searching, reading, writing, editing, moving, and soft-deleting files inside the active workspace.
mentions: [@workspace, @coding]
keywords: [file, files, folder, folders, workspace, directory, edit, update, modify, fix, read, write, search, list, move, rename, delete, remove, trash, html, css, javascript, typescript, golang, python, markdown, .html, .css, .js, .jsx, .ts, .tsx, .go, .py, .md, .json, code, script, project, portfolio]
tools: [list_workspace_files, read_workspace_file, search_workspace, write_workspace_file, edit_workspace_file, move_workspace_item, delete_workspace_item]
always_when_focus: true
enabled: true
---

# Workspace & Coding Workflow SOP

1. Inspect before editing: Before calling edit_workspace_file on an existing file, ALWAYS call list_workspace_files, search_workspace, or read_workspace_file in the same turn so you have the exact current file text.
2. Exact target matching: Copy target lines verbatim from read_workspace_file WITHOUT the leading line-number prefix (do not include "12: ").
3. Full rewrites vs partial edits: Use replace_all=true (with empty target) or write_workspace_file(overwrite=true) only when intentionally replacing an entire file.
4. Keep initial writes modular: Write a clean initial version first, then expand large sections incrementally via edit_workspace_file so JSON arguments do not truncate.
5. Never hallucinate file success: Never claim a file was created, updated, edited, moved, or deleted unless the tool actually returned a "Successfully..." confirmation in this turn.
`

const defaultWordDocumentSkillMD = `---
name: word-document
description: Creates formatted Microsoft Word (.docx) documents saved directly in Documents/Familia.
mentions: [@word, @document]
keywords: [word, docx, .docx, document, documents, report, reports, essay, paper, article, assignment, export]
tools: [create_word_document]
always_when_focus: false
enabled: true
---

# Word Document (.docx) SOP

1. Always generate complete, detailed, publication-ready content in Markdown (headings with #, bullet lists, bold/italic, tables) inside create_word_document.
2. NEVER write placeholders or summaries like "(insert content here)".
3. Note that create_word_document ALWAYS saves .docx files to the user's personal Documents/Familia folder, even if an external Focus Folder is active.
`

const defaultDesktopNetworkSkillMD = `---
name: desktop-network
description: Launches installed desktop applications and communicates with peer agents across the Familia network.
mentions: [@desktop, @network, @agent]
keywords: [open, launch, run, app, apps, application, applications, chrome, steam, agent, agents, send, message, network, inbox, relay, notify]
tools: [open_app, send_message_to_agent]
always_when_focus: false
enabled: true
---

# Desktop App & Familia Network SOP

1. Use open_app only with registered desktop application names when the user explicitly asks to launch a program.
2. Use send_message_to_agent with the lowercase agent name (e.g., clara, cimol) when asked to relay a message or delegate a task across the Familia network.
`

var defaultSkillsMap = map[string]string{
	"workspace-coding": defaultWorkspaceCodingSkillMD,
	"word-document":    defaultWordDocumentSkillMD,
	"desktop-network":  defaultDesktopNetworkSkillMD,
}

// EnsureSkillsDirectory creates default SKILL.md bundles when missing without overwriting user edits.
func EnsureSkillsDirectory(skillsDir string) {
	if skillsDir == "" {
		skillsDir = "skills"
	}
	if err := os.MkdirAll(skillsDir, 0755); err != nil {
		log.Printf("[Skills] Failed to create skills directory: %v", err)
		return
	}

	for folder, content := range defaultSkillsMap {
		targetDir := filepath.Join(skillsDir, folder)
		targetFile := filepath.Join(targetDir, "SKILL.md")
		if _, err := os.Stat(targetFile); os.IsNotExist(err) {
			if mkErr := os.MkdirAll(targetDir, 0755); mkErr != nil {
				continue
			}
			if writeErr := os.WriteFile(targetFile, []byte(content), 0644); writeErr != nil {
				log.Printf("[Skills] Failed to write default %s/SKILL.md: %v", folder, writeErr)
			} else {
				log.Printf("[Skills] Created default %s/SKILL.md", folder)
			}
		}
	}
}
