//go:build !windows && !darwin

package media

import (
	"fmt"
	"os/exec"
	"strings"
)

// ExecuteAction triggers MPRIS media playback (playerctl) or PulseAudio/ALSA volume on Linux.
func ExecuteAction(action string, steps int) (string, error) {
	if steps <= 0 {
		steps = 3
	} else if steps > 10 {
		steps = 10
	}
	pct := steps * 5

	switch strings.ToLower(strings.TrimSpace(action)) {
	case "play_pause", "play", "pause", "toggle":
		if err := exec.Command("playerctl", "play-pause").Run(); err != nil {
			return "", fmt.Errorf("playerctl play-pause failed: %w", err)
		}
		return "Toggled media play/pause.", nil
	case "next", "skip":
		if err := exec.Command("playerctl", "next").Run(); err != nil {
			return "", fmt.Errorf("playerctl next failed: %w", err)
		}
		return "Skipped to next track.", nil
	case "previous", "prev", "back":
		if err := exec.Command("playerctl", "previous").Run(); err != nil {
			return "", fmt.Errorf("playerctl previous failed: %w", err)
		}
		return "Returned to previous track.", nil
	case "stop":
		if err := exec.Command("playerctl", "stop").Run(); err != nil {
			return "", fmt.Errorf("playerctl stop failed: %w", err)
		}
		return "Stopped media playback.", nil
	case "volume_up", "vol_up":
		arg := fmt.Sprintf("+%d%%", pct)
		if err := exec.Command("pactl", "set-sink-volume", "@DEFAULT_SINK@", arg).Run(); err != nil {
			if err2 := exec.Command("amixer", "sset", "Master", fmt.Sprintf("%d%%+", pct)).Run(); err2 != nil {
				return "", fmt.Errorf("volume_up failed: %v / %v", err, err2)
			}
		}
		return fmt.Sprintf("Increased system volume (%d steps).", steps), nil
	case "volume_down", "vol_down":
		arg := fmt.Sprintf("-%d%%", pct)
		if err := exec.Command("pactl", "set-sink-volume", "@DEFAULT_SINK@", arg).Run(); err != nil {
			if err2 := exec.Command("amixer", "sset", "Master", fmt.Sprintf("%d%%-", pct)).Run(); err2 != nil {
				return "", fmt.Errorf("volume_down failed: %v / %v", err, err2)
			}
		}
		return fmt.Sprintf("Decreased system volume (%d steps).", steps), nil
	case "mute", "unmute":
		if err := exec.Command("pactl", "set-sink-mute", "@DEFAULT_SINK@", "toggle").Run(); err != nil {
			if err2 := exec.Command("amixer", "sset", "Master", "toggle").Run(); err2 != nil {
				return "", fmt.Errorf("mute toggle failed: %v / %v", err, err2)
			}
		}
		return "Toggled system mute.", nil
	default:
		return "", fmt.Errorf("unsupported media action %q", action)
	}
}
