---
name: memory-management
description: Save, update, or remove entries in long-term persistent memory (core read_memory handles searching/reading).
enabled: true
---
# Long-Term Memory Management SOP

## Files in This Skill
- `save_memory.go` — save a new memory entry (`title`, `content`)
- `update_memory.go` — update an existing memory entry (`title`, `new_content`, `mode`: `"overwrite"` or `"append"`)
- `remove_memory.go` — move an existing memory entry to trash (`title`)

## Operational Rules
1. Before calling `update_memory` or `remove_memory`, ALWAYS call the core `read_memory` tool first so `title` matches the exact stored title returned by the server.
2. Keep `save_memory` entries concise, factual, and well-titled so future `read_memory` searches find them easily.
