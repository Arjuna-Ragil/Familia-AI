package main

import (
	"context"
	"fmt"
	"log"
	"os/exec"
	"runtime"
	"syscall"
	"unsafe"

	"Familia/internal"
	"Familia/internal/services"

	"github.com/lxn/win"
	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

var (
	user32 = syscall.NewLazyDLL("user32.dll")
	procSetWindowLongPtr = user32.NewProc("SetWindowLongPtrW")
	procGetWindowLongPtr = user32.NewProc("GetWindowLongPtrW")
	procRegisterHotKey = user32.NewProc("RegisterHotKey")
	procGetMessageW = user32.NewProc("GetMessageW")
)

const (
	GWL_EXSTYLE = 0xFFFFFFFFFFFFFFEC
	WS_EX_TRANSPARENT = 0x00000020
	WS_EX_LAYERED = 0x00080000

	MOD_ALT     = 0x0001
	MOD_WIN     = 0x0008
)

type MSG struct {
	HWND    uintptr
	Message uint32
	WParam  uintptr
	LParam  uintptr
	Time    uint32
	Pt      struct{ X, Y int32 }
}

// App struct
type App struct {
	ctx              context.Context
	hwnd             win.HWND
	isGhostMode      bool
	networkService   *services.NetworkService
	llmRunnerService *services.LlmRunnerService
}

// NewApp creates a new App application struct
func NewApp(networkService *services.NetworkService, llmRunnerService *services.LlmRunnerService) *App {
	return &App{
		networkService:   networkService,
		llmRunnerService: llmRunnerService,
	}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	internal.SetAppContext(ctx)

	if a.networkService != nil {
		a.networkService.StartLifecycle(ctx)
	}

	title, err := syscall.UTF16PtrFromString("Familia")
	if err != nil {
		fmt.Println("failed to get window title: ", err)
	}
	a.hwnd = win.FindWindow(nil, title)

	a.RegisterHotKey(ctx)
}

func (a *App) shutdown(ctx context.Context) {
	if a.llmRunnerService != nil {
		a.llmRunnerService.Shutdown()
	}
}

func (a *App) ghostMode(enable bool){
	a.isGhostMode = enable

	ret, _, _ := procGetWindowLongPtr.Call(uintptr(a.hwnd), uintptr(GWL_EXSTYLE))

	var newStyle uintptr
	if enable {
		newStyle = ret | WS_EX_TRANSPARENT | WS_EX_LAYERED
	} else {
		newStyle = ret &^ WS_EX_TRANSPARENT
	}

	_, _, _ = procSetWindowLongPtr.Call(uintptr(a.hwnd), uintptr(GWL_EXSTYLE), newStyle)

	wailsRuntime.EventsEmit(a.ctx, "ghost_mode", enable)
}

func(a *App) RegisterHotKey(ctx context.Context){
	go func(){
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()

		ret, _, _ := procRegisterHotKey.Call(0, 1, uintptr(MOD_ALT|MOD_WIN), uintptr('H'))
		if ret == 0 {
			log.Println("failed to register hotkey")
		}

		fmt.Println("hotkey registered")

		var msg MSG

		for {
			ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
			if ret == 0 || ret == ^uintptr(0) {
				break
			}
			if msg.Message == win.WM_HOTKEY{
				if msg.WParam == 1 {
					fmt.Println("Hotkey Press")
					a.isGhostMode = !a.isGhostMode
					a.ghostMode(a.isGhostMode)
				}
			}
		}

	}()
}

func (a *App) OpenFile(filePath string) error {
	cmd := exec.Command("cmd", "/c", "start", "", filePath)
	return cmd.Start()
}

func (a *App) OpenFolder(filePath string) error {
	cmd := exec.Command("explorer", "/select,", filePath)
	return cmd.Start()
}