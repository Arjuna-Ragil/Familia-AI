package main

import (
	"context"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

type CursorPosPayload struct {
	NormX  float64 `json:"normX"`
	NormY  float64 `json:"normY"`
	Inside bool    `json:"inside"`
}

// WindowService manages multi-window visibility, 3D fullscreen overlay vs 2D compact layout,
// dynamic Raycaster click-through, and the Ghost Mode (ignore-all-clicks) lock.
type WindowService struct {
	mu           sync.Mutex
	winInitMu    sync.Mutex
	appState     *App
	platform     platformState
	avatarMode   string
	ghostLocked  bool
	interactive  bool
	cursorCancel context.CancelFunc
}

func NewWindowService(appState *App) *WindowService {
	return &WindowService{
		appState:    appState,
		avatarMode:  "3d",
		interactive: true,
	}
}

func (w *WindowService) ServiceShutdown() error {
	w.stopCursorLoop()
	return nil
}

func (w *WindowService) ensureSettingsWindow() *application.WebviewWindow {
	if w.appState == nil || w.appState.app == nil {
		return nil
	}
	w.winInitMu.Lock()
	defer w.winInitMu.Unlock()

	if w.appState.settingWindow != nil {
		return w.appState.settingWindow
	}

	win := w.appState.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:               "setting",
		Title:              "Familia-Setting",
		URL:                "/#/settings",
		Width:              540,
		Height:             660,
		MinWidth:           440,
		MinHeight:          480,
		MaxWidth:           960,
		MaxHeight:          1000,
		Hidden:             true,
		Frameless:          true,
		AlwaysOnTop:        false,
		BackgroundColour:   application.NewRGBA(0, 0, 0, 0),
		BackgroundType:     application.BackgroundTypeTransparent,
		ZoomControlEnabled: false,
		Windows: application.WindowsWindow{
			DisableFramelessWindowDecorations: true,
			EnableSwipeGestures:               false,
		},
		Mac: application.MacWindow{
			DisableShadow: true,
		},
		Linux: application.LinuxWindow{
			WindowIsTranslucent: true,
		},
	})
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		win.Hide()
		e.Cancel()
	})
	w.appState.settingWindow = win
	return win
}

func (w *WindowService) ensureHistoryWindow() *application.WebviewWindow {
	if w.appState == nil || w.appState.app == nil {
		return nil
	}
	w.winInitMu.Lock()
	defer w.winInitMu.Unlock()

	if w.appState.historyWindow != nil {
		return w.appState.historyWindow
	}

	win := w.appState.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:               "history",
		Title:              "Familia-History",
		URL:                "/#/history",
		Width:              460,
		Height:             620,
		MinWidth:           360,
		MinHeight:          420,
		MaxWidth:           900,
		MaxHeight:          1000,
		Hidden:             true,
		Frameless:          true,
		AlwaysOnTop:        false,
		BackgroundColour:   application.NewRGBA(0, 0, 0, 0),
		BackgroundType:     application.BackgroundTypeTransparent,
		ZoomControlEnabled: false,
		Windows: application.WindowsWindow{
			DisableFramelessWindowDecorations: true,
			EnableSwipeGestures:               false,
		},
		Mac: application.MacWindow{
			DisableShadow: true,
		},
		Linux: application.LinuxWindow{
			WindowIsTranslucent: true,
		},
	})
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		win.Hide()
		e.Cancel()
	})
	w.appState.historyWindow = win
	return win
}

func (w *WindowService) ShowSettingsWindow() {
	win := w.ensureSettingsWindow()
	if win == nil {
		return
	}
	win.Show()
	win.Focus()
}

func (w *WindowService) HideSettingsWindow() {
	if w.appState == nil || w.appState.settingWindow == nil {
		return
	}
	w.appState.settingWindow.Hide()
}

func (w *WindowService) ShowHistoryWindow() {
	win := w.ensureHistoryWindow()
	if win == nil {
		return
	}
	win.Show()
	win.Focus()
}

func (w *WindowService) HideHistoryWindow() {
	if w.appState == nil || w.appState.historyWindow == nil {
		return
	}
	w.appState.historyWindow.Hide()
}

func (w *WindowService) IsMainWindowVisible() bool {
	if w.appState == nil || w.appState.mainWindow == nil {
		return false
	}
	return w.appState.mainWindow.IsVisible()
}

func (w *WindowService) ShowMainWindow() {
	if w.appState == nil || w.appState.mainWindow == nil {
		return
	}
	w.appState.mainWindow.Show()
	w.appState.mainWindow.Focus()

	w.mu.Lock()
	is3D := w.avatarMode == "3d"
	w.mu.Unlock()
	if is3D {
		w.startCursorLoop()
	}
}

func (w *WindowService) HideMainWindow() {
	if w.appState == nil || w.appState.mainWindow == nil {
		return
	}
	w.stopCursorLoop()
	w.appState.mainWindow.Hide()
}

func (w *WindowService) ToggleMainWindow() bool {
	if w.IsMainWindowVisible() {
		w.HideMainWindow()
		return false
	}
	w.ShowMainWindow()
	return true
}

func (w *WindowService) IsGhostLocked() bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.ghostLocked
}

func (w *WindowService) SetGhostLock(enable bool) {
	w.mu.Lock()
	w.ghostLocked = enable
	interactive := w.interactive
	w.mu.Unlock()

	if enable {
		w.applyPlatformClickThrough(true)
	} else {
		w.applyPlatformClickThrough(!interactive)
	}

	if w.appState != nil && w.appState.app != nil {
		w.appState.app.Event.Emit("ghost_mode", enable)
	}
}

func (w *WindowService) ToggleGhostLock() bool {
	w.mu.Lock()
	next := !w.ghostLocked
	w.mu.Unlock()
	w.SetGhostLock(next)
	return next
}

// SetOverlayInteractive toggles dynamic click-through on the main window.
// When Ghost Lock (Win+Alt+H) is active, clicks are always ignored regardless of cursor hit-test.
func (w *WindowService) SetOverlayInteractive(interactive bool) {
	w.mu.Lock()
	if w.avatarMode != "3d" {
		interactive = true
	}
	w.interactive = interactive
	ghostLocked := w.ghostLocked
	w.mu.Unlock()

	if ghostLocked {
		w.applyPlatformClickThrough(true)
		return
	}
	w.applyPlatformClickThrough(!interactive)
}

// SetAvatarWindowMode switches the main window between 3D fullscreen overlay ("3d")
// and compact draggable 2D PNGTuber widget ("2d").
func (w *WindowService) SetAvatarWindowMode(mode string) {
	if w.appState == nil || w.appState.mainWindow == nil {
		return
	}

	normalized := "3d"
	if mode == "2d" {
		normalized = "2d"
	}

	mainWin := w.appState.mainWindow
	screen, _ := mainWin.GetScreen()
	if screen == nil && w.appState.app != nil {
		screen = w.appState.app.Screen.GetPrimary()
	}

	w.mu.Lock()
	w.avatarMode = normalized
	w.mu.Unlock()

	if normalized == "3d" {
		mainWin.SetMinSize(0, 0)
		mainWin.SetMaxSize(0, 0)
		if screen != nil && !screen.WorkArea.IsEmpty() {
			mainWin.SetBounds(screen.WorkArea)
		}
		mainWin.SetAlwaysOnTop(true)
		w.startCursorLoop()
		return
	}

	// Compact 2D PNGTuber mode
	w.stopCursorLoop()
	w.SetOverlayInteractive(true)
	mainWin.SetMinSize(400, 500)
	mainWin.SetMaxSize(600, 700)
	mainWin.SetSize(400, 500)
	if screen != nil && !screen.WorkArea.IsEmpty() {
		x := screen.WorkArea.X + (screen.WorkArea.Width-400)/2
		y := screen.WorkArea.Y + (screen.WorkArea.Height-500)/2
		mainWin.SetPosition(x, y)
	}
	mainWin.SetAlwaysOnTop(true)
}

func (w *WindowService) startCursorLoop() {
	w.stopCursorLoop()

	ctx, cancel := context.WithCancel(context.Background())
	w.mu.Lock()
	w.cursorCancel = cancel
	w.mu.Unlock()

	go func() {
		ticker := time.NewTicker(33 * time.Millisecond)
		defer ticker.Stop()

		var lastX, lastY int32 = -1, -1
		var lastInside bool

		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				w.mu.Lock()
				locked := w.ghostLocked
				is3D := w.avatarMode == "3d"
				w.mu.Unlock()

				if !is3D || locked {
					continue
				}

				normX, normY, px, py, inside := w.getCursorRelativeNormalized()
				if !inside && !lastInside {
					continue
				}
				if px == lastX && py == lastY && inside == lastInside {
					continue
				}
				lastX, lastY, lastInside = px, py, inside

				if w.appState != nil && w.appState.mainWindow != nil {
					w.appState.mainWindow.EmitEvent("cursor_pos", CursorPosPayload{
						NormX:  normX,
						NormY:  normY,
						Inside: inside,
					})
				}
			}
		}
	}()
}

func (w *WindowService) stopCursorLoop() {
	w.mu.Lock()
	cancel := w.cursorCancel
	w.cursorCancel = nil
	w.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}
