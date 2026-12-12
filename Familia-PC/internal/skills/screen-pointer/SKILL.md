---
name: screen-pointer
description: Visually guide the user on screen with a virtual pointer using a 0-100 coordinate grid.
keywords: point, tunjuk, arahkan, cursor, pointer, kursor, where is, sebelah mana, di mana, letak, highlight, mark
enabled: true
---
# Screen Pointer & Grid SOP

Use this skill whenever the user asks *where* something is on their screen or asks you to point at/highlight a button, icon, or area on screen.

## Tools in This Skill
- `inspect_screen_grid` — captures the current screen with a semi-transparent `0–100` X/Y coordinate reference grid.
- `point_at_screen` — moves Familia's pink virtual pointer dot onto `(x, y)` (`0–100` percentages) with an optional `label` (displays for 1 minute).

## Operational Rules
1. ALWAYS call `inspect_screen_grid` first before calling `point_at_screen`, so you read exact `0–100` coordinates from the grid rather than guessing:
   `call_tool({"name": "inspect_screen_grid", "arguments": {}})`
2. Then call `point_at_screen` with numeric `x` and `y` (`0–100`) directly inside `arguments` (do NOT wrap them inside a `"target"` string):
   `call_tool({"name": "point_at_screen", "arguments": {"x": 25, "y": 25, "label": "Click here"}})`
