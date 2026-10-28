package internal

import (
	"context"
	"log"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	TtsServerURL    string
	BaseServerURL   string
	SearchServerURL string
	LlmServerURL    string
	LlmModel        string
}

var AppConfig *Config
var AppCtx context.Context

func SetAppContext(ctx context.Context) {
	AppCtx = ctx
}

func getEnv(key, fallback string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return fallback
}

func LoadConfig() (*Config, error) {
	err := godotenv.Load()
	if err != nil {
		log.Println("[Config] Note: .env file not found or failed to load, falling back to system environment variables/defaults")
	}

	AppConfig = &Config{
		TtsServerURL:    getEnv("TTS_SERVER_URL", "http://localhost:8089/api/tts"),
		BaseServerURL:   getEnv("BASE_SERVER_URL", "http://localhost:8089"),
		SearchServerURL: getEnv("SEARCH_SERVER_URL", "http://localhost:8090"),
		LlmServerURL:    getEnv("LLM_SERVER_URL", "http://localhost:8080/v1/chat/completions"),
		LlmModel:        getEnv("LLM_MODEL", "gemma-4-E4B"),
	}

	return AppConfig, nil
}

// GetConfig returns the loaded configuration, or loads it if it hasn't been initialized yet.
func GetConfig() *Config {
	if AppConfig == nil {
		_, _ = LoadConfig()
	}
	return AppConfig
}
