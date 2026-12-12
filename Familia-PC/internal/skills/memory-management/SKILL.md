---
name: memory-management
description: Save, update, or remove local markdown notes in persistent memory (core read_memory handles file-tree inspection and searching).
keywords: remember, ingat, catat, save memory, simpan memory, update memory, hapus memory, lupa, forget, note, profile
enabled: true
---
# Local Markdown Memory SOP

Memories are stored locally as Markdown files in `Documents/Familia/memory/`:
- `profile.md` — learned user communication style and response preferences
- `topics/<slug>.md` — durable topic and project notes
- `daily/YYYY-MM-DD.md` — chronological daily notes

## Files in This Skill
- `save_memory.go` — save/append a memory note (`title`, `content`, optional `category`: `"topic"`, `"daily"`, `"profile"`)
- `update_memory.go` — update an existing memory file (`title`, `new_content`, `mode`: `"overwrite"` or `"append"`)
- `remove_memory.go` — safely move an existing memory file to `memory/.trash/` (`title`)

## Operational Rules
1. Before calling `update_memory` or `remove_memory`, ALWAYS call the core `read_memory` tool first (`query=""` or keyword) to inspect exact existing filenames/slugs.
2. Keep `save_memory` entries concise, factual, and well-titled so future `read_memory` lookups find them easily.
