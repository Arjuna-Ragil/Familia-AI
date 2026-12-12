---
name: familia-network
description: Launch local desktop applications registered in apps.json, check peer agent online/offline status over Tailscale P2P, and send direct messages to paired peer agents.
keywords: open app, buka aplikasi, launch, jalankan, chrome, steam, peer, agent, kirim pesan, send message, status agent, online, offline
enabled: true
---
# Desktop Apps & Peer Messaging SOP

## Files in This Skill
- `open_app.go` — launch a desktop app listed in `apps.json` (`app_name`)
- `check_agent_status.go` — ping paired peer agents directly over Tailscale to check real-time `ONLINE` / `OFFLINE` status (`agent_name` optional)
- `send_message_to_agent.go` — send a direct message to a paired peer AI agent (`receiver`, `content`)

## Operational Rules
1. For `open_app`, pass the exact configured key from `apps.json` (e.g., `"chrome"`, `"steam"`).
2. When checking availability or unsure which peer agents exist, call `check_agent_status` first.
3. For `send_message_to_agent`, provide both `receiver` agent name and non-empty `content`. Messaging is direct and fail-fast: if the target peer is offline, it returns an offline error immediately (no background queue).
