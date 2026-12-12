---
name: workspace-management
description: Browse, search, read, create, edit, move, and delete files in the active workspace or user-selected focus folder.
keywords: workspace, folder, file, directory, direktori, list files, baca file, read file, tulis file, write file, edit file, search file, cari file, hapus file, delete, rename, pindah, move
enabled: true
---
# Workspace & Coding Workflow SOP

All workspace file tools inside `skills/workspace-management/` are compiled Go tools invoked via `call_tool`.

## Files in This Skill
- `list_workspace_files.go` — list directory tree in active workspace (`path`, `max_depth`)
- `search_workspace.go` — text/grep search across files (`query`, `path`)
- `read_workspace_file.go` — read numbered lines from a file (`path`, `start_line`, `end_line`)
- `write_workspace_file.go` — create or overwrite a file (`path`, `content`, `overwrite`)
- `edit_workspace_file.go` — exact target-block search/replace (`path`, `target`, `replacement`, `replace_all`)
- `move_workspace_item.go` — batch rename or move files/folders (`items`, `overwrite`)
- `delete_workspace_item.go` — soft-delete items to workspace `.trash` (`paths`)

## Operational Rules
1. Inspect structure with `list_workspace_files` or `search_workspace`, then read exact line ranges with `read_workspace_file` before editing.
2. Prefer `edit_workspace_file` over overwriting whole files when modifying existing files; ensure `target` matches exact whitespace/indentation (use `replace_all: true` if intentional across the whole file).
3. Batch multiple renames/moves into one `move_workspace_item` `items` call, and multiple deletions into one `delete_workspace_item` `paths` call.
4. All paths stay strictly inside the active workspace (`Documents/Familia` by default, or the active user-selected focus folder).
5. Never claim a file was created, edited, moved, or deleted unless the tool returned a confirmation in this turn.
