//go:build darwin

package media

import (
	"fmt"
	"os/exec"
	"strings"
)

// ExecuteAction triggers macOS media/volume controls via osascript.
func ExecuteAction(action string, steps int) (string, error) {
	if steps <= 0 {
		steps = 3
	} else if steps > 10 {
		steps = 10
	}
	delta := steps * 6

	switch strings.ToLower(strings.TrimSpace(action)) {
	case "play_pause", "play", "pause", "toggle":
		if err := exec.Command("osascript", "-e", `tell application "System Events" to key code 16 using {command down, option down}`).Run(); err != nil {
			// Fallback to Music/Spotify if media key synthesis isn't permitted
			_ = exec.Command("osascript", "-e", `if application "Spotify" is running then tell application "Spotify" to playpause`).Run()
			_ = exec.Command("osascript", "-e", `if application "Music" is running then tell application "Music" to playpause`).Run()
		}
		return "Toggled media play/pause.", nil
	case "next", "skip":
		_ = exec.Command("osascript", "-e", `if application "Spotify" is running then tell application "Spotify" to next track`).Run()
		_ = exec.Command("osascript", "-e", `if application "Music" is running then tell application "Music" to next track`).Run()
		return "Skipped to next track.", nil
	case "previous", "prev", "back":
		_ = exec.Command("osascript", "-e", `if application "Spotify" is running then tell application "Spotify" to previous track`).Run()
		_ = exec.Command("osascript", "-e", `if application "Music" is running then tell application "Music" to previous track`).Run()
		return "Returned to previous track.", nil
	case "stop":
		_ = exec.Command("osascript", "-e", `if application "Spotify" is running then tell application "Spotify" to pause`).Run()
		_ = exec.Command("osascript", "-e", `if application "Music" is running then tell application "Music" to pause`).Run()
		return "Stopped media playback.", nil
	case "volume_up", "vol_up":
		script := fmt.Sprintf(`set volume output volume ((output volume of (get volume settings)) + %d)`, delta)
		if err := exec.Command("osascript", "-e", script).Run(); err != nil {
			return "", err
		}
		return fmt.Sprintf("Increased system volume (%d steps).", steps), nil
	case "volume_down", "vol_down":
		script := fmt.Sprintf(`set volume output volume ((output volume of (get volume settings)) - %d)`, delta)
		if err := exec.Command("osascript", "-e", script).Run(); err != nil {
			return "", err
		}
		return fmt.Sprintf("Decreased system volume (%d steps).", steps), nil
	case "mute", "unmute":
		script := `set volume output muted (not (output muted of (get volume settings)))`
		if err := exec.Command("osascript", "-e", script).Run(); err != nil {
			return "", err
		}
		return "Toggled system mute.", nil
	default:
		return "", fmt.Errorf("unsupported media action %q", action)
	}
}
