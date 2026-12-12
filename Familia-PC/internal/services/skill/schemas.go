package skill

import "Familia/internal/dto"

func newToolSchema(name, description string, properties map[string]any, required ...string) dto.Tool {
	if properties == nil {
		properties = map[string]any{}
	}
	params := map[string]any{
		"type":       "object",
		"properties": properties,
	}
	if len(required) > 0 {
		params["required"] = required
	}
	return dto.Tool{
		Type: "function",
		Function: &dto.ToolFunction{
			Name:        name,
			Description: description,
			Parameters:  params,
		},
	}
}

func strProp(desc string) map[string]any {
	return map[string]any{"type": "string", "description": desc}
}

func enumProp(desc string, values ...string) map[string]any {
	return map[string]any{"type": "string", "enum": values, "description": desc}
}

func intProp(desc string) map[string]any {
	return map[string]any{"type": "integer", "description": desc}
}

func numProp(desc string) map[string]any {
	return map[string]any{"type": "number", "description": desc}
}

func boolProp(desc string) map[string]any {
	return map[string]any{"type": "boolean", "description": desc}
}

var compiledToolSchemas = map[string]dto.Tool{
	// screen-pointer
	"inspect_screen_grid": newToolSchema(
		"inspect_screen_grid",
		"Captures the current screen with a 0-100 X/Y coordinate reference grid. ALWAYS call this before point_at_screen so you read exact coordinates instead of guessing.",
		nil,
	),
	"point_at_screen": newToolSchema(
		"point_at_screen",
		"Moves Familia's pink virtual pointer dot onto (x, y) screen percentages (0-100) with an optional short label. Call inspect_screen_grid first.",
		map[string]any{
			"x":     numProp("Horizontal screen percentage (0-100)"),
			"y":     numProp("Vertical screen percentage (0-100)"),
			"label": strProp("Optional short tooltip label near the pointer"),
		},
		"x", "y",
	),

	// daily-assistant
	"get_weather": newToolSchema(
		"get_weather",
		"Fetches current weather, hourly rain probabilities (next 18h), and multi-day forecast via Open-Meteo. Leave location empty to auto-detect local weather.",
		map[string]any{
			"location": strProp("City or region name (e.g. 'Bandung', 'Tokyo'), or empty string for local weather"),
			"days":     intProp("Forecast days (1-7, default 3)"),
		},
	),
	"set_timer": newToolSchema(
		"set_timer",
		"Creates a persistent timer or clock-time reminder.",
		map[string]any{
			"label":            strProp("Short description of the timer or reminder"),
			"duration_minutes": numProp("Relative duration in minutes"),
			"duration_seconds": numProp("Relative duration in seconds"),
			"duration_hours":   numProp("Relative duration in hours"),
			"at_time":          strProp("Target clock time in 24-hour HH:MM local time or RFC3339"),
		},
		"label",
	),
	"list_timers": newToolSchema(
		"list_timers",
		"Lists all active timers and reminders with their ID, label, and remaining time.",
		nil,
	),
	"cancel_timer": newToolSchema(
		"cancel_timer",
		"Cancels an active timer or reminder by ID, label keyword, or 'all'.",
		map[string]any{
			"query": strProp("Timer ID, label keyword, or 'all'"),
		},
		"query",
	),
	"media_control": newToolSchema(
		"media_control",
		"Controls active OS media playback (Spotify, YouTube/browser, VLC) or system volume via OS media keys.",
		map[string]any{
			"action": enumProp("Media action to perform", "play_pause", "next", "previous", "stop", "volume_up", "volume_down", "mute"),
			"steps":  intProp("Optional volume step count (1-10, default 3) for volume_up/volume_down"),
		},
		"action",
	),

	// document-creation
	"create_word_document": newToolSchema(
		"create_word_document",
		"Generates a formatted Microsoft Word (.docx) file in Documents/Familia from Markdown or HTML content.",
		map[string]any{
			"filename": strProp("Descriptive filename without .docx extension"),
			"content":  strProp("Document body in clean Markdown (headings, lists, tables, bold/italic) or basic HTML"),
		},
		"filename", "content",
	),
	"create_excel_document": newToolSchema(
		"create_excel_document",
		"Generates a styled Excel (.xlsx) workbook in Documents/Familia. Supports multi-sheet 'sheets' array or single-sheet 'sheet_name'/'headers'/'rows'.",
		map[string]any{
			"filename": strProp("Descriptive filename without .xlsx extension"),
			"sheets": map[string]any{
				"type":        "array",
				"description": "List of sheets: [{\"name\":\"Summary\",\"headers\":[...],\"rows\":[[...]]}]",
				"items": map[string]any{
					"type": "object",
				},
			},
			"sheet_name": strProp("Tab name for single-sheet shortcut"),
			"headers": map[string]any{
				"type":        "array",
				"description": "Header row for single-sheet shortcut",
				"items":       map[string]any{},
			},
			"rows": map[string]any{
				"type":        "array",
				"description": "Data rows (numbers, text, booleans, or Excel formulas starting with '=')",
				"items":       map[string]any{"type": "array", "items": map[string]any{}},
			},
		},
		"filename",
	),

	// familia-network
	"open_app": newToolSchema(
		"open_app",
		"Launches a local desktop application configured in apps.json (e.g. 'chrome', 'steam').",
		map[string]any{
			"app_name": strProp("Application key configured in apps.json"),
		},
		"app_name",
	),
	"check_agent_status": newToolSchema(
		"check_agent_status",
		"Pings paired peer agents over Tailscale P2P to check real-time ONLINE/OFFLINE status.",
		map[string]any{
			"agent_name": strProp("Optional peer agent name; omit to check all paired peers"),
		},
	),
	"send_message_to_agent": newToolSchema(
		"send_message_to_agent",
		"Sends a direct message to a paired peer AI agent over Tailscale P2P.",
		map[string]any{
			"receiver": strProp("Target paired peer agent name"),
			"content":  strProp("Message text to send"),
		},
		"receiver", "content",
	),

	// memory-management
	"save_memory": newToolSchema(
		"save_memory",
		"Saves or appends a persistent markdown memory note in Documents/Familia/memory/.",
		map[string]any{
			"title":    strProp("Concise title or slug for the memory entry"),
			"content":  strProp("Markdown/text content to persist"),
			"category": enumProp("Memory category (default 'topic')", "topic", "daily", "profile"),
		},
		"title", "content",
	),
	"update_memory": newToolSchema(
		"update_memory",
		"Updates an existing memory file (call read_memory first to verify exact title/slug).",
		map[string]any{
			"title":       strProp("Existing memory title, slug, or relative path"),
			"new_content": strProp("New content to write or append"),
			"mode":        enumProp("Write mode", "overwrite", "append"),
		},
		"title", "new_content", "mode",
	),
	"remove_memory": newToolSchema(
		"remove_memory",
		"Safely moves an existing memory file to memory/.trash/ (call read_memory first).",
		map[string]any{
			"title": strProp("Existing memory title, slug, or path"),
		},
		"title",
	),

	// workspace-management
	"list_workspace_files": newToolSchema(
		"list_workspace_files",
		"Lists files and directories in the active workspace or focus folder.",
		map[string]any{
			"path":      strProp("Relative directory path ('' or '.' for root)"),
			"max_depth": intProp("Max recursion depth (default 2, max 5)"),
		},
	),
	"search_workspace": newToolSchema(
		"search_workspace",
		"Case-insensitive text search across files in the active workspace.",
		map[string]any{
			"query": strProp("Search text"),
			"path":  strProp("Optional relative subdirectory or file scope"),
		},
		"query",
	),
	"read_workspace_file": newToolSchema(
		"read_workspace_file",
		"Reads numbered lines from a file in the active workspace.",
		map[string]any{
			"path":       strProp("Relative file path inside active workspace"),
			"start_line": intProp("Optional 1-based start line"),
			"end_line":   intProp("Optional 1-based inclusive end line"),
		},
		"path",
	),
	"write_workspace_file": newToolSchema(
		"write_workspace_file",
		"Creates or overwrites a UTF-8 file in the active workspace.",
		map[string]any{
			"path":      strProp("Relative file path inside active workspace"),
			"content":   strProp("Full UTF-8 content to write"),
			"overwrite": boolProp("Set true to overwrite an existing file (default false)"),
		},
		"path", "content",
	),
	"edit_workspace_file": newToolSchema(
		"edit_workspace_file",
		"Replaces an exact target substring/block inside an existing workspace file.",
		map[string]any{
			"path":        strProp("Relative file path inside active workspace"),
			"target":      strProp("Exact substring/block to replace"),
			"replacement": strProp("Replacement text (empty string deletes target)"),
			"replace_all": boolProp("Replace all occurrences (default false)"),
		},
		"path", "target", "replacement",
	),
	"move_workspace_item": newToolSchema(
		"move_workspace_item",
		"Renames or moves files/folders inside the active workspace.",
		map[string]any{
			"items": map[string]any{
				"type":        "array",
				"description": "List of {source, destination} moves/renames",
				"items":       map[string]any{"type": "object"},
			},
			"source":      strProp("Single-item fallback source path"),
			"destination": strProp("Single-item fallback destination path"),
			"overwrite":   boolProp("Overwrite destination if it exists (default false)"),
		},
	),
	"delete_workspace_item": newToolSchema(
		"delete_workspace_item",
		"Soft-deletes workspace files/folders into .trash.",
		map[string]any{
			"paths": map[string]any{
				"type":        "array",
				"description": "List of relative paths to soft-delete",
				"items":       map[string]any{"type": "string"},
			},
			"path": strProp("Single-item fallback relative path"),
		},
	),
}

// GetCompiledToolSchema returns the direct OpenAI function-calling schema for a built-in skill tool.
func GetCompiledToolSchema(name string) (dto.Tool, bool) {
	t, ok := compiledToolSchemas[name]
	return t, ok
}
