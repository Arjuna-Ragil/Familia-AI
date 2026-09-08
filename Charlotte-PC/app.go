package main

import (
	"context"

	"github.com/lxn/win"
)

// var (
// 	user32 = syscall.NewLazyDLL("user32.dll")
// 	setWindowLongPtr = user32.NewProc("SetWindowLongPtrW")
// 	getWindowLongPtr = user32.NewProc("GetWindowLongPtrW")
// )

// const (
// 	GWL_EXSTYLE = 0xFFFFFFFFFFFFFFEC
// 	WS_EX_TRANSPARENT = 0x00000020
// 	WS_EX_LAYERED = 0x00080000
// )

// App struct
type App struct {
	ctx context.Context
	hwnd win.HWND
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	// title, err := syscall.UTF16PtrFromString("Charlotte")
	// if err != nil{
	// 	fmt.Println("failed to get window title: ", err)
	// }
	// a.hwnd = win.FindWindow(nil, title)
	
	// ret, _, _ := getWindowLongPtr.Call(uintptr(a.hwnd), uintptr(GWL_EXSTYLE))

	// newStyle := ret | WS_EX_TRANSPARENT | WS_EX_LAYERED

	// _, _, _ =setWindowLongPtr.Call(uintptr(a.hwnd), uintptr(GWL_EXSTYLE), newStyle)
}