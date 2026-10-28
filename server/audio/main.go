package main

import (
	"charlotte-audio/internal/stt"
	"charlotte-audio/internal/tts"
	"fmt"
	"log"

	"github.com/gin-gonic/gin"
)

func main() {
	ttsService, err := tts.NewTtsService()
	if err != nil {
		log.Fatalf("Failed to initialize TTS service: %v", err)
	}

	sttService, err := stt.NewSttService()
	if err != nil {
		log.Fatalf("Failed to initialize STT service: %v", err)
	}

	ttsHandler := tts.NewTtsHandler(ttsService)
	sttHandler := stt.NewSttHandler(sttService)

	r := gin.Default()
	r.POST("/api/tts", ttsHandler.Generate)
	r.POST("/api/stt", sttHandler.Transcribe)

	fmt.Println("Audio Service (TTS & STT) running on :8090")
	if err := r.Run(":8090"); err != nil {
		log.Fatal(err)
	}
}
