package main

import (
	"context"
	_ "embed"
	"fmt"
	"log"
	"sync/atomic"

	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/sense"
	"Familia/internal/services"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/updater"
	ghprovider "github.com/wailsapp/wails/v3/pkg/updater/providers/github"
)

// appVersion can be overridden at build time via:
// -ldflags "-X main.appVersion=1.0.0"
var appVersion = "0.1.0"

//go:embed build/appicon.png
var trayIcon []byte

type TrayDeps struct {
	WindowService    *WindowService
	ProactiveService *services.ProactiveService
	StateTracker     *sense.StateTracker
	InitialConfig    *internal.Config
}

func setupSystemTray(app *application.App, deps TrayDeps) {
	ghProvider, err := ghprovider.New(ghprovider.Config{
		Repository:    "Arjuna-Ragil/Familia-AI",
		ChecksumAsset: "checksums.txt",
	})
	if err != nil {
		log.Printf("[Updater] Provider init warning: %v", err)
	} else if err := app.Updater.Init(updater.Config{
		CurrentVersion: appVersion,
		Providers:      []updater.Provider{ghProvider},
	}); err != nil {
		log.Printf("[Updater] Init warning: %v", err)
	}

	systray := app.SystemTray.New()
	if len(trayIcon) > 0 {
		systray.SetIcon(trayIcon)
	}
	systray.SetTooltip("Familia")

	menu := app.Menu.New()

	showHideLabel := func(visible bool) string {
		if visible {
			return "Hide Familia"
		}
		return "Show Familia"
	}

	showHideItem := menu.Add(showHideLabel(true))
	toggleVisibility := func() {
		visible := deps.WindowService.ToggleMainWindow()
		showHideItem.SetLabel(showHideLabel(visible))
	}
	showHideItem.OnClick(func(_ *application.Context) {
		toggleVisibility()
	})
	systray.OnClick(toggleVisibility)

	ghostItem := menu.AddCheckbox("Ghost Lock (Click-Through)", deps.WindowService.IsGhostLocked())
	ghostItem.OnClick(func(_ *application.Context) {
		deps.WindowService.SetGhostLock(ghostItem.Checked())
	})

	// Keep tray checkbox synced when Ghost Lock is toggled via hotkey (Win+Alt+H).
	app.Event.On("ghost_mode", func(e *application.CustomEvent) {
		if enabled, ok := e.Data.(bool); ok {
			ghostItem.SetChecked(enabled)
		}
	})

	proactiveEnabled := false
	if deps.InitialConfig != nil {
		proactiveEnabled = deps.InitialConfig.ProactiveEnabled
	}
	dndItem := menu.AddCheckbox("Do Not Disturb", !proactiveEnabled)
	dndItem.OnClick(func(_ *application.Context) {
		dnd := dndItem.Checked()
		cfg, err := internal.LoadConfig()
		if err != nil || cfg == nil {
			log.Printf("[Tray] Failed to load config for DND toggle: %v", err)
			dndItem.SetChecked(!dnd)
			return
		}
		cfg.ProactiveEnabled = !dnd
		if err := internal.SaveConfig(cfg); err != nil {
			log.Printf("[Tray] Failed to save config for DND toggle: %v", err)
			dndItem.SetChecked(!dnd)
			return
		}
		if deps.StateTracker != nil {
			deps.StateTracker.SetSamplingEnabled(cfg.ProactiveEnabled)
		}
		if deps.ProactiveService != nil {
			deps.ProactiveService.NotifyConfigChanged()
		}
	})

	menu.AddSeparator()

	startupItem := menu.AddCheckbox("Run on Startup", helpers.IsAutoStartEnabled())
	startupItem.OnClick(func(_ *application.Context) {
		want := startupItem.Checked()
		if err := helpers.SetAutoStart(want); err != nil {
			log.Printf("[Tray] Failed to update startup setting: %v", err)
			startupItem.SetChecked(!want)
			app.Dialog.Error().
				SetTitle("Run on Startup").
				SetMessage(fmt.Sprintf("Could not update startup setting: %v", err)).
				Show()
		}
	})

	var checkingUpdate atomic.Bool
	updateItem := menu.Add("Check for Updates")
	updateItem.OnClick(func(_ *application.Context) {
		if !checkingUpdate.CompareAndSwap(false, true) {
			return
		}
		go func() {
			defer checkingUpdate.Store(false)

			rel, err := app.Updater.Check(context.Background())
			if err != nil {
				app.Dialog.Error().
					SetTitle("Check for Updates").
					SetMessage(fmt.Sprintf("Failed to check for updates:\n%v", err)).
					Show()
				return
			}
			if rel == nil {
				app.Dialog.Info().
					SetTitle("Familia").
					SetMessage(fmt.Sprintf("You are already on the latest version (v%s).", appVersion)).
					Show()
				return
			}

			dlg := app.Dialog.Question().
				SetTitle("Update Available").
				SetMessage(fmt.Sprintf("Familia v%s is available (current: v%s).\nDownload and install now?", rel.Version, appVersion))

			updateBtn := dlg.AddButton("Update Now")
			laterBtn := dlg.AddButton("Later")
			dlg.SetDefaultButton(updateBtn)
			dlg.SetCancelButton(laterBtn)

			updateBtn.OnClick(func() {
				go func() {
					if err := app.Updater.DownloadAndInstall(context.Background()); err != nil {
						app.Dialog.Error().
							SetTitle("Update Failed").
							SetMessage(fmt.Sprintf("Failed to install update:\n%v", err)).
							Show()
						return
					}
					if err := app.Updater.Restart(context.Background()); err != nil {
						app.Dialog.Error().
							SetTitle("Restart Failed").
							SetMessage(fmt.Sprintf("Update downloaded, please restart manually:\n%v", err)).
							Show()
					}
				}()
			})

			dlg.Show()
		}()
	})

	menu.AddSeparator()

	quitItem := menu.Add("Quit")
	quitItem.OnClick(func(_ *application.Context) {
		app.Quit()
	})

	systray.SetMenu(menu)
}
