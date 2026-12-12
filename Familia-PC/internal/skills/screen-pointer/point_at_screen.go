package screenpointer

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"Familia/internal"
	"Familia/internal/helpers"
	"github.com/kbinani/screenshot"
)

type PointAtScreenArgs struct {
	X      *float64 `json:"x"`                // Horizontal percentage (0-100)
	Y      *float64 `json:"y"`                // Vertical percentage (0-100)
	Label  string   `json:"label,omitempty"`  // Optional short tooltip label
	Target string   `json:"target,omitempty"` // Fallback if a small LLM puts "x=25, y=25" in target
}

var (
	reCoordX = regexp.MustCompile(`(?i)\bx\s*[:=]\s*(-?\d+(?:\.\d+)?)`)
	reCoordY = regexp.MustCompile(`(?i)\by\s*[:=]\s*(-?\d+(?:\.\d+)?)`)
)

func init() {
	helpers.RegisterTool("point_at_screen", runPointAtScreen)
}

func runPointAtScreen(argumentsJSON string) string {
	var args PointAtScreenArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing point_at_screen arguments: " + err.Error() + `. Example: {"x": 25, "y": 25, "label": "Click here"}`
	}
	if (args.X == nil || args.Y == nil) && strings.TrimSpace(args.Target) != "" {
		if mx := reCoordX.FindStringSubmatch(args.Target); len(mx) == 2 {
			if v, err := strconv.ParseFloat(mx[1], 64); err == nil {
				args.X = &v
			}
		}
		if my := reCoordY.FindStringSubmatch(args.Target); len(my) == 2 {
			if v, err := strconv.ParseFloat(my[1], 64); err == nil {
				args.Y = &v
			}
		}
	}
	if args.X == nil || args.Y == nil {
		return `Error: numeric 'x' and 'y' (0-100) are required in arguments. Example: {"name": "point_at_screen", "arguments": {"x": 25, "y": 25, "label": "Click here"}}`
	}

	const defaultDurationMs = 60000

	bounds := screenshot.GetDisplayBounds(0)
	winX, winY, winW, winH, ok := internal.GetMainWindowPhysicalBounds()
	var normX, normY float64
	if ok {
		normX, normY = helpers.MapDisplayPercentToWindowNorm(*args.X, *args.Y, bounds, winX, winY, winW, winH)
	} else {
		normX = helpers.ClampNorm(*args.X / 100.0)
		normY = helpers.ClampNorm(*args.Y / 100.0)
	}

	label := strings.TrimSpace(args.Label)
	internal.EmitEvent("virtual_pointer", map[string]any{
		"normX":      normX,
		"normY":      normY,
		"label":      label,
		"durationMs": defaultDurationMs,
	})
	if label != "" {
		return fmt.Sprintf("Pointing at (x=%.1f%%, y=%.1f%%) with label %q for 1 minute.", *args.X, *args.Y, label)
	}
	return fmt.Sprintf("Pointing at (x=%.1f%%, y=%.1f%%) for 1 minute.", *args.X, *args.Y)
}
