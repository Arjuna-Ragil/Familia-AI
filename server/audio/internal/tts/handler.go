package tts

import (
	"charlotte-audio/internal"
	"net/http"

	"github.com/gin-gonic/gin"
)

type TtsRequest struct {
	Text string `json:"text" binding:"required"`
	Sid  int    `json:"sid" binding:"required"`
}

type TtsHandler struct {
	ttsService *TtsService
}

func NewTtsHandler(ttsService *TtsService) *TtsHandler {
	return &TtsHandler{
		ttsService: ttsService,
	}
}

func (h *TtsHandler) Generate(c *gin.Context) {
	var req TtsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Wrong JSON Format"})
		return
	}

	samples, sampleRate, err := h.ttsService.Generate(req.Text, req.Sid)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	wavBytes, err := internal.CreateWavFile(samples, sampleRate)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create WAV file"})
		return
	}

	c.Data(http.StatusOK, "audio/wav", wavBytes)
}
