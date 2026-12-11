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

	"github.com/wailsapp/wails/v3/pkg/application"
	"golang.design/x/hotkey"
)

// LifeCycleService manages backend service startup, shutdown, and global hotkey listeners.
type LifeCycleService struct {
	app              *application.App
	windowService    *WindowService
	hk               *hotkey.Hotkey
	networkService   *services.NetworkService
	llmRunnerService *services.LlmRunnerService
	stateTracker     *sense.StateTracker
	proactiveService *services.ProactiveService
	timerService     *services.TimerService
	memoryService    *services.MemoryService
	sttRunnerService *services.SttRunnerService
}

type LifeCycleDeps struct {
	WindowService    *WindowService
	NetworkService   *services.NetworkService
	LlmRunnerService *services.LlmRunnerService
	SttRunnerService *services.SttRunnerService
	StateTracker     *sense.StateTracker
	ProactiveService *services.ProactiveService
	TimerService     *services.TimerService
	MemoryService    *services.MemoryService
}

func NewLifeCycleService(app *application.App, deps LifeCycleDeps) *LifeCycleService {
	return &LifeCycleService{
		app:              app,
		windowService:    deps.WindowService,
		networkService:   deps.NetworkService,
		llmRunnerService: deps.LlmRunnerService,
		sttRunnerService: deps.SttRunnerService,
		stateTracker:     deps.StateTracker,
		proactiveService: deps.ProactiveService,
		timerService:     deps.TimerService,
		memoryService:    deps.MemoryService,
	}
}

func (s *LifeCycleService) ServiceStartup(ctx context.Context, _ application.ServiceOptions) error {
	internal.SetAppContext(ctx)
	internal.SetWailsApp(s.app)

	if workspaceDir, err := workspace.EnsureHomeDir(); err != nil {
		log.Printf("[Workspace] Failed to initialize workspace folder: %v", err)
	} else {
		log.Printf("[Workspace] Workspace ready at: %s", workspaceDir)
	}

	if s.networkService != nil {
		s.networkService.StartLifecycle(ctx)
	}

	if s.stateTracker != nil {
		cfg := internal.GetConfig()
		s.stateTracker.Start(ctx, cfg != nil && cfg.ProactiveEnabled)
	}

	if s.proactiveService != nil {
		s.proactiveService.Start(ctx)
	}

	if s.timerService != nil {
		s.timerService.Start(ctx)
	}

	if s.memoryService != nil {
		s.memoryService.Start(ctx)
	}

	if s.windowService != nil {
		s.windowService.initPlatformWindow()
	}
	s.RegisterHotKey(ctx)
	return nil
}

func (s *LifeCycleService) ServiceShutdown() error {
	if s.hk != nil {
		_ = s.hk.Unregister()
	}
	if s.memoryService != nil {
		s.memoryService.InterruptBackgroundWork()
	}
	if s.llmRunnerService != nil {
		s.llmRunnerService.Shutdown()
	}
	if s.sttRunnerService != nil {
		s.sttRunnerService.Shutdown()
	}
	return nil
}

func (s *LifeCycleService) RegisterHotKey(ctx context.Context) {
	go func() {
		hk := hotkey.New(getGhostHotkeyModifiers(), hotkey.KeyH)
		if err := hk.Register(); err != nil {
			log.Println("failed to register hotkey:", err)
			return
		}
		s.hk = hk
		fmt.Println("hotkey registered")

		for range hk.Keydown() {
			fmt.Println("Hotkey Press")
			if s.windowService != nil {
				s.windowService.ToggleGhostLock()
			}
		}
	}()
}

func (s *LifeCycleService) OpenFile(filePath string) error {
	return helpers.OpenFile(filePath)
}

func (s *LifeCycleService) OpenFolder(filePath string) error {
	return helpers.OpenFolder(filePath)
}
