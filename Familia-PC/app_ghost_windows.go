//go:build windows

package main

import (
	"fmt"
	"syscall"
	"unsafe"

	"github.com/lxn/win"
	"golang.design/x/hotkey"
)

var (
	user32               = syscall.NewLazyDLL("user32.dll")
	procSetWindowLongPtr = user32.NewProc("SetWindowLongPtrW")
	procGetWindowLongPtr = user32.NewProc("GetWindowLongPtrW")
	procGetCursorPos     = user32.NewProc("GetCursorPos")
)

const (
	GWL_EXSTYLE       = 0xFFFFFFFFFFFFFFEC
	WS_EX_TRANSPARENT = 0x00000020
	WS_EX_LAYERED     = 0x00080000
)

type winPoint struct {
	X int32
	Y int32
}

type platformState struct {
	hwnd win.HWND
}

func (w *WindowService) initPlatformWindow() {
	title, err := syscall.UTF16PtrFromString("Familia")
	if err != nil {
		fmt.Println("failed to get window title:", err)
		return
	}
	w.platform.hwnd = win.FindWindow(nil, title)
}

func (w *WindowService) applyPlatformClickThrough(passThrough bool) {
	if w.platform.hwnd == 0 {
		w.initPlatformWindow()
	}
	if w.platform.hwnd == 0 {
		return
	}

	ret, _, _ := procGetWindowLongPtr.Call(uintptr(w.platform.hwnd), uintptr(GWL_EXSTYLE))

	var newStyle uintptr
	if passThrough {
		newStyle = ret | WS_EX_TRANSPARENT | WS_EX_LAYERED
	} else {
		newStyle = ret &^ WS_EX_TRANSPARENT
	}

	if newStyle != ret {
		_, _, _ = procSetWindowLongPtr.Call(uintptr(w.platform.hwnd), uintptr(GWL_EXSTYLE), newStyle)
	}
}

func (w *WindowService) getCursorRelativeNormalized() (float64, float64, int32, int32, bool) {
	if w.appState == nil || w.appState.mainWindow == nil {
		return 0, 0, 0, 0, false
	}
	var pt winPoint
	ok, _, _ := procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	if ok == 0 {
		return 0, 0, 0, 0, false
	}

	pb := w.appState.mainWindow.PhysicalBounds()
	if pb.Width <= 0 || pb.Height <= 0 {
		return 0, 0, pt.X, pt.Y, false
	}

	relX := float64(int(pt.X)-pb.X) / float64(pb.Width)
	relY := float64(int(pt.Y)-pb.Y) / float64(pb.Height)
	inside := relX >= 0 && relX <= 1 && relY >= 0 && relY <= 1
	return relX, relY, pt.X, pt.Y, inside
}

func getGhostHotkeyModifiers() []hotkey.Modifier {
	return []hotkey.Modifier{hotkey.ModAlt, hotkey.ModWin}
}
