---
name: familia-network
description: Launch local desktop applications registered in apps.json and send messages to connected peer agents.
enabled: true
---
# Desktop Apps & Peer Messaging SOP

## Files in This Skill
- `open_app.go` — launch a desktop app listed in `apps.json` (`app_name`)
- `send_message_to_agent.go` — send a direct message to another AI agent (`receiver`, `content`)

## Operational Rules
1. For `open_app`, pass the exact configured key from `apps.json` (e.g., `"chrome"`, `"steam"`).
2. For `send_message_to_agent`, provide both `receiver` agent name and non-empty `content`.
