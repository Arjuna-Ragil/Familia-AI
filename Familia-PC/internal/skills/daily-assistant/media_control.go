package dailyassistant

import (
	"encoding/json"
	"strings"

	"Familia/internal/helpers"
	"Familia/internal/helpers/media"
)

type MediaControlArgs struct {
	Action string `json:"action"`          // One of: play_pause, next, previous, stop, volume_up, volume_down, mute
	Steps  int    `json:"steps,omitempty"` // Optional volume steps (1-10, default 3)
}

func init() {
	helpers.RegisterTool("media_control", runMediaControl)
}

func runMediaControl(argumentsJSON string) string {
	var args MediaControlArgs
	if strings.TrimSpace(argumentsJSON) != "" {
		if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
			return "Error parsing media_control arguments: " + err.Error()
		}
	}

	action := strings.TrimSpace(args.Action)
	if action == "" {
		return "Error: 'action' is required (play_pause, next, previous, stop, volume_up, volume_down, mute)."
	}

	msg, err := media.ExecuteAction(action, args.Steps)
	if err != nil {
		return "Error controlling media: " + err.Error()
	}
	return msg
}
