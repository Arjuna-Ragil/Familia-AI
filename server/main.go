package main

import (
	"charlotte-server/tts"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
)

type TtsRequest struct {
	Text string `json:"text" binding:"required"`
}

func main() {
	ttsService, err := tts.NewTtsService()
	if err != nil {
		panic(err)
	}

	router := gin.Default()

	router.POST("/api/tts", func(c *gin.Context) {
		var req TtsRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Wrong JSON Format"})
			return
		}

		samples, sampleRate, err := ttsService.Generate(req.Text)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		wavBytes, err := tts.CreateWavFile(samples, sampleRate)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create WAV file"})
			return
		}

		c.Data(http.StatusOK, "audio/wav", wavBytes)
	})

	log.Println("Server jalan di port 8080...")
	_ = router.Run(":8080")
}