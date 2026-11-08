//go:build !windows && !darwin

package main

import (
	"log"

	"golang.design/x/hotkey"
)

type platformState struct{}

func (a *App) initPlatformWindow() {}

func (a *App) applyPlatformGhostMode(enable bool) {
	log.Printf("[GhostMode] Click-through toggled: %v (platform fallback)", enable)
}

func getGhostHotkeyModifiers() []hotkey.Modifier {
	return []hotkey.Modifier{hotkey.Mod1, hotkey.Mod4}
}

