package main

import (
	"charlotte-tts/internal"
	"fmt"
	"log"

	"github.com/gin-gonic/gin"
)

func main() {
	ttsService, err := internal.NewTtsService()
	if err != nil {
		log.Fatalf("Failed to initialize TTS service: %v", err)
	}

	handler := internal.NewTtsHandler(ttsService)

	r := gin.Default()
	r.POST("/api/tts", handler.Generate)

	fmt.Println("TTS Service running on :8090")
	if err := r.Run(":8090"); err != nil {
		log.Fatal(err)
	}
}
