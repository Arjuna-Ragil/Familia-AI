package dailyassistant

import (
	"fmt"
	"strings"
	"time"

	"Familia/internal/helpers"
	"Familia/internal/helpers/timers"
)

func init() {
	helpers.RegisterTool("list_timers", runListTimers)
}

func runListTimers(_ string) string {
	list, err := timers.ListTimers()
	if err != nil {
		return "Error reading timers: " + err.Error()
	}
	if len(list) == 0 {
		return "No active timers or reminders."
	}

	now := time.Now()
	var sb strings.Builder
	fmt.Fprintf(&sb, "Active timers (%d):\n", len(list))
	for _, t := range list {
		remaining := t.TargetAt.Sub(now)
		elapsed := now.Sub(t.StartedAt)
		status := fmt.Sprintf("%s remaining", timers.FormatDurationHuman(remaining))
		if remaining <= 0 {
			status = "due now"
		}
		fmt.Fprintf(&sb, "- [%s] %q: %s (target: %s, elapsed: %s)\n",
			t.ID,
			t.Label,
			status,
			t.TargetAt.Format("2006-01-02 15:04:05"),
			timers.FormatDurationHuman(elapsed),
		)
	}
	return strings.TrimSpace(sb.String())
}
