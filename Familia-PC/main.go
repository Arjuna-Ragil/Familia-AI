package main

import (
	"embed"
	"log"
	"net/http"
	"strings"

	"Familia/internal"
	"Familia/internal/handlers"
	"Familia/internal/helpers"
	"Familia/internal/helpers/memory"
	"Familia/internal/sense"
	"Familia/internal/services"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

type App struct {
	app           *application.App
	mainWindow    *application.WebviewWindow
	settingWindow *application.WebviewWindow
	historyWindow *application.WebviewWindow
}

func main() {
	helpers.EnsureToolsDirectory()

	cfg, err := internal.LoadConfig()
	if err != nil {
		log.Println("Error loading config:", err)
	}

	networkService := services.NewNetworkService(cfg)
	networkHandler := handlers.NewNetworkHandler(networkService)

	stateTracker := sense.NewStateTracker()
	proactiveHandler := handlers.NewProactiveHandler(stateTracker)

	modelService := services.NewModelService()
	settingsHandler := handlers.NewSettingsHandler(modelService)
	settingsHandler.SetStateTracker(stateTracker)

	llmRunnerService := services.NewLlmRunnerService(cfg)
	llmRunnerHandler := handlers.NewLlmRunnerHandler(llmRunnerService)

	sttRunnerService := services.NewSttRunnerService(cfg)
	sttRunnerHandler := handlers.NewSttRunnerHandler(sttRunnerService)

	ttsRunnerService := services.NewTtsRunnerService(cfg)
	ttsRunnerHandler := handlers.NewTtsRunnerHandler(ttsRunnerService)

	memoryService := services.NewMemoryService(cfg)
	memoryService.SetStateTracker(stateTracker)
	internal.SetMemoryPromptBuilder(func() string {
		dir, err := memory.GetBaseDir()
		if err != nil {
			return ""
		}
		return memory.BuildPromptContext(dir)
	})

	// app := NewApp(networkService, llmRunnerService)
	// app.SetStateTracker(stateTracker)
	// app.SetMemoryService(memoryService)
	// app.SetSttRunnerService(sttRunnerService)

	chatService := services.NewChatService(cfg)
	chatService.SetStateTracker(stateTracker)
	chatService.SetMemoryService(memoryService)
	chatHandler := handlers.NewChatHandler(chatService)

	llmRunnerService.SetOnServerStarted(memoryService.NotifyLlamaStarted)
	settingsHandler.SetMemoryService(memoryService)

	proactiveService := services.NewProactiveService(cfg, chatService, stateTracker)
	// app.SetProactiveService(proactiveService)
	proactiveHandler.SetProactiveService(proactiveService)
	settingsHandler.SetProactiveService(proactiveService)

	timerService := services.NewTimerService(chatService)

	ttsService, err := services.NewTtsService(cfg)
	if err != nil {
		println("Failed to initialize TTS Service:", err.Error())
	}
	ttsHandler := handlers.NewTtsHandler(ttsService)

	sttService := services.NewSttService(cfg)
	sttHandler := handlers.NewSttHandler(sttService)

	// Deprecated wails v2 build (good for reference)
	//
	// Create application with options
	// err = wails.Run(&options.App{
	// 	Title:       "Familia",
	// 	Width:       400,
	// 	Height:      500,
	// 	MinWidth:    400,
	// 	MinHeight:   500,
	// 	MaxWidth:    600,
	// 	MaxHeight:   700,
	// 	Frameless:   true,
	// 	AlwaysOnTop: true,
	// 	Windows: &windows.Options{
	// 		WebviewIsTransparent:              true,
	// 		WindowIsTranslucent:               true,
	// 		DisableFramelessWindowDecorations: true,
	// 		WebviewGpuIsDisabled:              false,
	// 		IsZoomControlEnabled:              false,
	// 		DisablePinchZoom:                  true,
	// 	},
	// 	Mac: &mac.Options{
	// 		WebviewIsTransparent: true,
	// 	},
	// 	Linux: &linux.Options{
	// 		WindowIsTranslucent: true,
	// 	},
	// 	AssetServer: &assetserver.Options{
	// 		Assets:  assets,
	// 		Handler: modelService,
	// 	},
	// 	BackgroundColour: &options.RGBA{A: 0},
	// 	OnStartup:        app.startup,
	// 	OnShutdown:       app.shutdown,
	// 	Bind: []interface{}{
	// 		app,
	// 		chatHandler,
	// 		ttsHandler,
	// 		sttHandler,
	// 		networkHandler,
	// 		settingsHandler,
	// 		llmRunnerHandler,
	// 		sttRunnerHandler,
	// 		ttsRunnerHandler,
	// 		proactiveHandler,
	// 	},
	// })

	app := &App{}

	app.app = application.New(application.Options{
		Name:        "Familia",
		Description: "Your personal AI companion right on your screen",
		Services: []application.Service{
			application.NewService(chatHandler),
			application.NewService(ttsHandler),
			application.NewService(sttHandler),
			application.NewService(networkHandler),
			application.NewService(settingsHandler),
			application.NewService(llmRunnerHandler),
			application.NewService(sttRunnerHandler),
			application.NewService(ttsRunnerHandler),
			application.NewService(proactiveHandler),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
			Middleware: func(next http.Handler) http.Handler {
				return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					if strings.HasPrefix(r.URL.Path, "/models/") || strings.HasPrefix(r.URL.Path, "/images/") {
						modelService.ServeHTTP(w, r)
						return
					}
					next.ServeHTTP(w, r)
				})
			},
		},
	})

	windowService := NewWindowService(app)
	app.app.RegisterService(application.NewService(windowService))

	app.app.RegisterService(application.NewService(NewLifeCycleService(app.app, LifeCycleDeps{
		WindowService:    windowService,
		NetworkService:   networkService,
		LlmRunnerService: llmRunnerService,
		SttRunnerService: sttRunnerService,
		StateTracker:     stateTracker,
		ProactiveService: proactiveService,
		TimerService:     timerService,
		MemoryService:    memoryService,
	})))

	app.mainWindow = app.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:               "main",
		Title:              "Familia",
		URL:                "/",
		Width:              400,
		Height:             500,
		Frameless:          true,
		AlwaysOnTop:        true,
		BackgroundColour:   application.NewRGBA(0, 0, 0, 0),
		BackgroundType:     application.BackgroundTypeTransparent,
		ZoomControlEnabled: false,
		Windows: application.WindowsWindow{
			DisableFramelessWindowDecorations: true,
			HiddenOnTaskbar: true,
			EnableSwipeGestures: false,
		},
		Mac: application.MacWindow{
			DisableShadow: true,
		},
		Linux: application.LinuxWindow{
			WindowIsTranslucent: true,
		},
	})

	app.settingWindow = app.app.Window.NewWithOptions(application.WebviewWindowOptions{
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
			EnableSwipeGestures: false,
		},
		Mac: application.MacWindow{
			DisableShadow: true,
		},
		Linux: application.LinuxWindow{
			WindowIsTranslucent: true,
		},
	})
	app.settingWindow.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		app.settingWindow.Hide()
		e.Cancel()
	})

	app.historyWindow = app.app.Window.NewWithOptions(application.WebviewWindowOptions{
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
			EnableSwipeGestures: false,
		},
		Mac: application.MacWindow{
			DisableShadow: true,
		},
		Linux: application.LinuxWindow{
			WindowIsTranslucent: true,
		},
	})
	app.historyWindow.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		app.historyWindow.Hide()
		e.Cancel()
	})

	setupSystemTray(app.app, TrayDeps{
		WindowService:    windowService,
		ProactiveService: proactiveService,
		StateTracker:     stateTracker,
		InitialConfig:    cfg,
	})

	err = app.app.Run()
	if err != nil {
		panic(err)
	}
}
