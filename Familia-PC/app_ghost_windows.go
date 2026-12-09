//go:build windows

package main

import (
	"fmt"
	"syscall"

	"github.com/lxn/win"
	"golang.design/x/hotkey"
)

var (
	user32               = syscall.NewLazyDLL("user32.dll")
	procSetWindowLongPtr = user32.NewProc("SetWindowLongPtrW")
	procGetWindowLongPtr = user32.NewProc("GetWindowLongPtrW")
)

const (
	GWL_EXSTYLE       = 0xFFFFFFFFFFFFFFEC
	WS_EX_TRANSPARENT = 0x00000020
	WS_EX_LAYERED     = 0x00080000
)

type platformState struct {
	hwnd win.HWND
}

func (s *LifeCycleService) initPlatformWindow() {
	title, err := syscall.UTF16PtrFromString("Familia")
	if err != nil {
		fmt.Println("failed to get window title:", err)
		return
	}
	s.platform.hwnd = win.FindWindow(nil, title)
}

func (s *LifeCycleService) applyPlatformGhostMode(enable bool) {
	if s.platform.hwnd == 0 {
		s.initPlatformWindow()
	}

	ret, _, _ := procGetWindowLongPtr.Call(uintptr(s.platform.hwnd), uintptr(GWL_EXSTYLE))

	var newStyle uintptr
	if enable {
		newStyle = ret | WS_EX_TRANSPARENT | WS_EX_LAYERED
	} else {
		newStyle = ret &^ WS_EX_TRANSPARENT
	}

	_, _, _ = procSetWindowLongPtr.Call(uintptr(s.platform.hwnd), uintptr(GWL_EXSTYLE), newStyle)
}

func getGhostHotkeyModifiers() []hotkey.Modifier {
	return []hotkey.Modifier{hotkey.ModAlt, hotkey.ModWin}
}

