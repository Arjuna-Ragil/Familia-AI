package main

import (
	"embed"
	"log"

	"Familia/internal"
	"Familia/internal/handlers"
	"Familia/internal/helpers"
	"Familia/internal/sense"
	"Familia/internal/services"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
	"github.com/wailsapp/wails/v2/pkg/options/mac"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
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

	app := NewApp(networkService, llmRunnerService)
	app.SetStateTracker(stateTracker)

	chatService := services.NewChatService(cfg)
	chatService.SetStateTracker(stateTracker)
	chatHandler := handlers.NewChatHandler(chatService)

	proactiveService := services.NewProactiveService(cfg, chatService, stateTracker)
	app.SetProactiveService(proactiveService)
	proactiveHandler.SetProactiveService(proactiveService)
	settingsHandler.SetProactiveService(proactiveService)

	ttsService, err := services.NewTtsService(cfg)
	if err != nil {
		println("Failed to initialize TTS Service:", err.Error())
	}
	ttsHandler := handlers.NewTtsHandler(ttsService)

	sttService := services.NewSttService(cfg)
	sttHandler := handlers.NewSttHandler(sttService)

	// Create application with options
	err = wails.Run(&options.App{
		Title:       "Familia",
		Width:       400,
		Height:      500,
		MinWidth:    400,
		MinHeight:   500,
		MaxWidth:    600,
		MaxHeight:   700,
		Frameless:   true,
		AlwaysOnTop: true,
		Windows: &windows.Options{
			WebviewIsTransparent:              true,
			WindowIsTranslucent:               true,
			DisableFramelessWindowDecorations: true,
			WebviewGpuIsDisabled:              false,
			IsZoomControlEnabled:              false,
			DisablePinchZoom:                  true,
		},
		Mac: &mac.Options{
			WebviewIsTransparent: true,
			WindowIsTranslucent:  true,
		},
		Linux: &linux.Options{
			WindowIsTranslucent: true,
		},
		AssetServer: &assetserver.Options{
			Assets:  assets,
			Handler: modelService,
		},
		BackgroundColour: &options.RGBA{A: 0},
		OnStartup:        app.startup,
		OnShutdown:       app.shutdown,
		Bind: []interface{}{
			app,
			chatHandler,
			ttsHandler,
			sttHandler,
			networkHandler,
			settingsHandler,
			llmRunnerHandler,
			proactiveHandler,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
