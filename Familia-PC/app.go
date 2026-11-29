package main

import (
	"context"
	"fmt"
	"log"

	"Familia/internal"
	"Familia/internal/helpers"
	"Familia/internal/helpers/workspace"
	"Familia/internal/sense"
	"Familia/internal/services"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"golang.design/x/hotkey"
)

// App struct
type App struct {
	ctx              context.Context
	platform         platformState
	isGhostMode      bool
	hk               *hotkey.Hotkey
	networkService   *services.NetworkService
	llmRunnerService *services.LlmRunnerService
	stateTracker     *sense.StateTracker
	proactiveService *services.ProactiveService
	memoryService    *services.MemoryService
	sttRunnerService *services.SttRunnerService
}

// NewApp creates a new App application struct
func NewApp(networkService *services.NetworkService, llmRunnerService *services.LlmRunnerService) *App {
	return &App{
		networkService:   networkService,
		llmRunnerService: llmRunnerService,
	}
}

func (a *App) SetStateTracker(tracker *sense.StateTracker) {
	a.stateTracker = tracker
}

func (a *App) SetProactiveService(proactiveService *services.ProactiveService) {
	a.proactiveService = proactiveService
}

func (a *App) SetMemoryService(memoryService *services.MemoryService) {
	a.memoryService = memoryService
}

func (a *App) SetSttRunnerService(sttRunnerService *services.SttRunnerService) {
	a.sttRunnerService = sttRunnerService
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	internal.SetAppContext(ctx)

	if workspaceDir, err := workspace.EnsureHomeDir(); err != nil {
		log.Printf("[Workspace] Failed to initialize workspace folder: %v", err)
	} else {
		log.Printf("[Workspace] Workspace ready at: %s", workspaceDir)
	}

	if a.networkService != nil {
		a.networkService.StartLifecycle(ctx)
	}

	if a.stateTracker != nil {
		cfg := internal.GetConfig()
		a.stateTracker.Start(ctx, cfg != nil && cfg.ProactiveEnabled)
	}

	if a.proactiveService != nil {
		a.proactiveService.Start(ctx)
	}

	if a.memoryService != nil {
		a.memoryService.Start(ctx)
	}

	a.initPlatformWindow()
	a.RegisterHotKey(ctx)
}

func (a *App) shutdown(ctx context.Context) {
	if a.hk != nil {
		_ = a.hk.Unregister()
	}
	if a.memoryService != nil {
		a.memoryService.InterruptBackgroundWork()
	}
	if a.llmRunnerService != nil {
		a.llmRunnerService.Shutdown()
	}
	if a.sttRunnerService != nil {
		a.sttRunnerService.Shutdown()
	}
}

func (a *App) ghostMode(enable bool) {
	a.isGhostMode = enable
	a.applyPlatformGhostMode(enable)
	wailsRuntime.EventsEmit(a.ctx, "ghost_mode", enable)
}

func (a *App) RegisterHotKey(ctx context.Context) {
	go func() {
		hk := hotkey.New(getGhostHotkeyModifiers(), hotkey.KeyH)
		if err := hk.Register(); err != nil {
			log.Println("failed to register hotkey:", err)
			return
		}
		a.hk = hk
		fmt.Println("hotkey registered")

		for range hk.Keydown() {
			fmt.Println("Hotkey Press")
			a.isGhostMode = !a.isGhostMode
			a.ghostMode(a.isGhostMode)
		}
	}()
}

func (a *App) OpenFile(filePath string) error {
	return helpers.OpenFile(filePath)
}

func (a *App) OpenFolder(filePath string) error {
	return helpers.OpenFolder(filePath)
}
