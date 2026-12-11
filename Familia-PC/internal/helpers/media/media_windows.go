//go:build windows

package media

import (
	"fmt"
	"strings"
	"syscall"
	"time"
)

var (
	user32          = syscall.NewLazyDLL("user32.dll")
	procKeybdEvent  = user32.NewProc("keybd_event")
)

const (
	keyeventfKeyUp = 0x0002

	vkVolumeMute     = 0xAD
	vkVolumeDown     = 0xAE
	vkVolumeUp       = 0xAF
	vkMediaNextTrack = 0xB0
	vkMediaPrevTrack = 0xB1
	vkMediaStop      = 0xB2
	vkMediaPlayPause = 0xB3
)

func pressVirtualKey(vk uintptr) {
	procKeybdEvent.Call(vk, 0, 0, 0)
	time.Sleep(15 * time.Millisecond)
	procKeybdEvent.Call(vk, 0, keyeventfKeyUp, 0)
}

// ExecuteAction triggers an OS-level media or volume key event on Windows.
func ExecuteAction(action string, steps int) (string, error) {
	if steps <= 0 {
		steps = 3
	} else if steps > 10 {
		steps = 10
	}

	switch strings.ToLower(strings.TrimSpace(action)) {
	case "play_pause", "play", "pause", "toggle":
		pressVirtualKey(vkMediaPlayPause)
		return "Toggled media play/pause.", nil
	case "next", "skip":
		pressVirtualKey(vkMediaNextTrack)
		return "Skipped to next track.", nil
	case "previous", "prev", "back":
		pressVirtualKey(vkMediaPrevTrack)
		return "Returned to previous track.", nil
	case "stop":
		pressVirtualKey(vkMediaStop)
		return "Stopped media playback.", nil
	case "volume_up", "vol_up":
		for i := 0; i < steps; i++ {
			pressVirtualKey(vkVolumeUp)
			time.Sleep(15 * time.Millisecond)
		}
		return fmt.Sprintf("Increased system volume (%d steps).", steps), nil
	case "volume_down", "vol_down":
		for i := 0; i < steps; i++ {
			pressVirtualKey(vkVolumeDown)
			time.Sleep(15 * time.Millisecond)
		}
		return fmt.Sprintf("Decreased system volume (%d steps).", steps), nil
	case "mute", "unmute":
		pressVirtualKey(vkVolumeMute)
		return "Toggled system mute.", nil
	default:
		return "", fmt.Errorf("unsupported media action %q", action)
	}
}
