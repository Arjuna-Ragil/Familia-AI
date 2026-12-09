//go:build !windows && !darwin

package main

import (
	"log"

	"golang.design/x/hotkey"
)

type platformState struct{}

func (w *WindowService) initPlatformWindow() {}

func (w *WindowService) applyPlatformClickThrough(passThrough bool) {
	log.Printf("[WindowService] Click-through toggled: %v (platform fallback)", passThrough)
}

func (w *WindowService) getCursorRelativeNormalized() (float64, float64, int32, int32, bool) {
	return 0, 0, 0, 0, false
}

func getGhostHotkeyModifiers() []hotkey.Modifier {
	return []hotkey.Modifier{hotkey.Mod1, hotkey.Mod4}
}
