package main

import (
	"embed"
	"log"

	"Familia/internal"
	"Familia/internal/handlers"
	"Familia/internal/helpers"
	"Familia/internal/helpers/memory"
	"Familia/internal/sense"
	"Familia/internal/services"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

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

	app := application.New(application.Options{
        Name: "Familia",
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
        },
    })
	app.RegisterService(application.NewService(NewLifeCycleService(app, LifeCycleDeps{
		NetworkService:   networkService,
		LlmRunnerService: llmRunnerService,
		SttRunnerService: sttRunnerService,
		StateTracker:     stateTracker,
		ProactiveService: proactiveService,
		MemoryService:    memoryService,
	})))

    app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:       "Familia",
		Width:       400,
		Height:      500,
		MinWidth:    400,
		MinHeight:   500,
		MaxWidth:    600,
		MaxHeight:   700,
		Frameless:   true,
		AlwaysOnTop: true,
		BackgroundColour: application.NewRGBA(0,0,0,0),
		ZoomControlEnabled: false,
		Windows: application.WindowsWindow{
			DisableFramelessWindowDecorations: true,
			//
			// Deprecated windows customization (v2)
			//
			// WebviewIsTransparent:              true,
			// WindowIsTranslucent:               true,
			// WebviewGpuIsDisabled:              false,
			// IsZoomControlEnabled:              false,
			// DisablePinchZoom:                  true,
		},
    })

    err = app.Run()
    if err != nil {
        panic(err)
    }
}
