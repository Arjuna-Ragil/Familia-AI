package dailyassistant

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"Familia/internal/helpers"
	"Familia/internal/helpers/timers"
)

type SetTimerArgs struct {
	Label           string  `json:"label"`                      // Required short description of the timer/reminder
	DurationSeconds float64 `json:"duration_seconds,omitempty"` // Optional relative duration in seconds
	DurationMinutes float64 `json:"duration_minutes,omitempty"` // Optional relative duration in minutes
	DurationHours   float64 `json:"duration_hours,omitempty"`   // Optional relative duration in hours
	AtTime          string  `json:"at_time,omitempty"`          // Optional target clock time ("HH:MM" 24h local time, or RFC3339)
}

func init() {
	helpers.RegisterTool("set_timer", runSetTimer)
}

func runSetTimer(argumentsJSON string) string {
	var args SetTimerArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing set_timer arguments: " + err.Error()
	}

	label := strings.TrimSpace(args.Label)
	if label == "" {
		label = "Reminder"
	}

	now := time.Now()
	var targetAt time.Time

	totalDur := time.Duration(args.DurationHours*float64(time.Hour)) +
		time.Duration(args.DurationMinutes*float64(time.Minute)) +
		time.Duration(args.DurationSeconds*float64(time.Second))

	if totalDur > 0 {
		targetAt = now.Add(totalDur)
	} else if at := strings.TrimSpace(args.AtTime); at != "" {
		if parsed, err := time.Parse(time.RFC3339, at); err == nil {
			targetAt = parsed
		} else if parsedHM, err := parseClockTime(at, now); err == nil {
			targetAt = parsedHM
		} else {
			return fmt.Sprintf("Error: could not parse at_time %q. Use 24-hour HH:MM (e.g. 21:30) or RFC3339.", at)
		}
	} else {
		return "Error: provide a positive duration (duration_minutes / duration_seconds / duration_hours) or at_time."
	}

	if !targetAt.After(now) {
		return "Error: target time must be in the future."
	}

	entry, err := timers.AddTimer(label, now, targetAt)
	if err != nil {
		return "Error saving timer: " + err.Error()
	}

	remaining := timers.FormatDurationHuman(targetAt.Sub(now))
	return fmt.Sprintf("Timer set (id=%s): %q will trigger in %s at %s.",
		entry.ID, entry.Label, remaining, entry.TargetAt.Format("15:04:05"))
}

func parseClockTime(raw string, now time.Time) (time.Time, error) {
	layouts := []string{"15:04:05", "15:04", "3:04PM", "3:04 PM"}
	upper := strings.ToUpper(strings.TrimSpace(raw))
	for _, layout := range layouts {
		if t, err := time.Parse(layout, upper); err == nil {
			candidate := time.Date(now.Year(), now.Month(), now.Day(), t.Hour(), t.Minute(), t.Second(), 0, now.Location())
			if !candidate.After(now) {
				candidate = candidate.Add(24 * time.Hour)
			}
			return candidate, nil
		}
	}
	return time.Time{}, fmt.Errorf("invalid clock time")
}
