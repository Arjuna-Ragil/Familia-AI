package internal

import (
	"fmt"
	"strings"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
)

var (
	wailsAppMu sync.RWMutex
	wailsApp   *application.App
)

// SetWailsApp stores the active Wails v3 application instance for backend event and dialog calls.
func SetWailsApp(app *application.App) {
	wailsAppMu.Lock()
	wailsApp = app
	wailsAppMu.Unlock()
}

func getWailsApp() *application.App {
	wailsAppMu.RLock()
	app := wailsApp
	wailsAppMu.RUnlock()
	if app != nil {
		return app
	}
	return application.Get()
}

// EmitEvent broadcasts an event to all Wails v3 windows if an application instance is active.
func EmitEvent(name string, data ...any) {
	if app := getWailsApp(); app != nil {
		app.Event.Emit(name, data...)
	}
}

// GetMainWindowPhysicalBounds returns the physical pixel bounds of the "main" window if available.
func GetMainWindowPhysicalBounds() (int, int, int, int, bool) {
	app := getWailsApp()
	if app == nil {
		return 0, 0, 0, 0, false
	}
	win, ok := app.Window.GetByName("main")
	if !ok || win == nil {
		return 0, 0, 0, 0, false
	}
	wv, ok := win.(*application.WebviewWindow)
	if !ok || wv == nil {
		return 0, 0, 0, 0, false
	}
	pb := wv.PhysicalBounds()
	if pb.Width <= 0 || pb.Height <= 0 {
		return 0, 0, 0, 0, false
	}
	return pb.X, pb.Y, pb.Width, pb.Height, true
}

// OnEvent registers a Wails v3 custom event listener on the active application instance.
func OnEvent(name string, fn func()) {
	if app := getWailsApp(); app != nil {
		app.Event.On(name, func(_ *application.CustomEvent) {
			if fn != nil {
				fn()
			}
		})
	}
}

// OpenDirectoryDialog prompts the user to select a single directory via Wails v3's dialog manager.
func OpenDirectoryDialog(title string) (string, error) {
	app := getWailsApp()
	if app == nil {
		return "", fmt.Errorf("wails application is not initialized")
	}
	return app.Dialog.OpenFile().
		SetTitle(title).
		CanChooseDirectories(true).
		CanChooseFiles(false).
		PromptForSingleSelection()
}

// OpenFileDialog prompts the user to select a single file with an optional extension filter.
func OpenFileDialog(title, filterName, filterPattern string) (string, error) {
	app := getWailsApp()
	if app == nil {
		return "", fmt.Errorf("wails application is not initialized")
	}
	dlg := app.Dialog.OpenFile().SetTitle(title)
	if strings.TrimSpace(filterPattern) != "" {
		dlg.AddFilter(filterName, filterPattern)
	}
	return dlg.PromptForSingleSelection()
}
