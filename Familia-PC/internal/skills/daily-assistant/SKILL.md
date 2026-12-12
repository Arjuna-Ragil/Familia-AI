---
name: daily-assistant
description: Everyday utility tools including live weather & rain forecasts and persistent timers & reminders.
keywords: weather, cuaca, hujan, rain, forecast, suhu, temperature, timer, alarm, reminder, ingatkan, remind, music, musik, lagu, song, spotify, youtube, video, play, pause, resume, skip, next song, previous, volume, mute, unmute
enabled: true
---
# Daily Assistant Utilities SOP

General-purpose daily assistant tools for weather lookups, timers, and clock-time reminders.

## Tools in This Skill

### Weather & Rain Forecast
- `get_weather` — fetches current weather, hourly rain probabilities (next 18h), and multi-day forecast via Open-Meteo.
  - `location` (optional string): city or region name (e.g. `"Bandung"`, `"Tokyo"`). Leave empty (`""`) when the user asks about local weather (*"will it rain later?"*, *"what's the weather like?"*) so it auto-detects the device's approximate location via IP.
  - `days` (optional integer, `1`–`7`, default `3`): number of forecast days.

### Timers & Reminders
Timers and reminders are persisted locally in `Documents/Familia/timers.json` and checked every 30 seconds in the background. When a timer expires (or if one expired while the app was closed), Familia automatically reminds the user.
- `set_timer` — create a new timer or reminder (`label` required; plus one of `duration_minutes`, `duration_seconds`, `duration_hours`, or `at_time` in `"HH:MM"` 24-hour / RFC3339 format).
- `list_timers` — list all active timers/reminders with their ID, label, start time, target time, elapsed time, and remaining time.
- `cancel_timer` — cancel an active timer by `query` (timer ID, label keyword, or `"all"`).

### Media & Volume Control
- `media_control` — controls active OS media playback (Spotify, YouTube/browsers, VLC, etc.) or system volume via OS media keys.
  - `action` (required string): `"play_pause"`, `"next"`, `"previous"`, `"stop"`, `"volume_up"`, `"volume_down"`, or `"mute"`.
  - `steps` (optional integer, `1`–`10`, default `3`): step count for `volume_up` / `volume_down`.

## Operational Rules
1. When the user asks about current weather, temperature, or whether it will rain later without naming a city, call `get_weather` with `location: ""`. When they specify a city, pass it in `location`.
2. When the user asks to set a timer or reminder (e.g. "10 minutes for noodles" or "remind me at 21:00"), call `set_timer` immediately.
3. When the user asks how much time is left on a timer, call `list_timers` first to read the exact remaining duration.
4. When the user asks to stop or delete a timer, call `cancel_timer` with the timer ID or label.
5. When the user asks to pause/play/skip music or adjust/mute volume, call `media_control` with the matching `action`.
