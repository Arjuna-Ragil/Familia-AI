package dailyassistant

import (
	"encoding/json"
	"fmt"
	"strings"

	"Familia/internal/helpers"
	"Familia/internal/helpers/timers"
)

type CancelTimerArgs struct {
	Query string `json:"query"` // Timer ID, label keyword, or "all"
}

func init() {
	helpers.RegisterTool("cancel_timer", runCancelTimer)
}

func runCancelTimer(argumentsJSON string) string {
	var args CancelTimerArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing cancel_timer arguments: " + err.Error()
	}

	query := strings.TrimSpace(args.Query)
	if query == "" {
		return "Error: 'query' (timer ID, label, or 'all') is required."
	}

	removed, err := timers.CancelTimer(query)
	if err != nil {
		return "Error cancelling timer: " + err.Error()
	}
	if len(removed) == 0 {
		return fmt.Sprintf("No active timer matched %q.", query)
	}

	names := make([]string, 0, len(removed))
	for _, t := range removed {
		names = append(names, fmt.Sprintf("%q (%s)", t.Label, t.ID))
	}
	return fmt.Sprintf("Cancelled %d timer(s): %s.", len(removed), strings.Join(names, ", "))
}
