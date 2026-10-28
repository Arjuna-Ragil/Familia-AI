package stt

import (
	"io"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

type SttHandler struct {
	sttService *SttService
}

func NewSttHandler(sttService *SttService) *SttHandler {
	return &SttHandler{
		sttService: sttService,
	}
}

func (h *SttHandler) Transcribe(c *gin.Context) {
	var audioBytes []byte
	contentType := c.GetHeader("Content-Type")

	if strings.HasPrefix(contentType, "multipart/form-data") {
		// Tangani upload file melalui multipart/form-data (misal dari form upload)
		file, _, err := c.Request.FormFile("audio")
		if err != nil {
			// Coba fallback dengan key "file"
			file, _, err = c.Request.FormFile("file")
		}
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Missing audio file in multipart form (key 'audio' or 'file')"})
			return
		}
		defer file.Close()

		data, err := io.ReadAll(file)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read uploaded audio file"})
			return
		}
		audioBytes = data
	} else {
		// Tangani raw binary stream langsung dari body (misal dari fetch/xhr blob langsung)
		data, err := io.ReadAll(c.Request.Body)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to read audio request body"})
			return
		}
		audioBytes = data
	}

	if len(audioBytes) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Audio content is empty"})
		return
	}

	text, err := h.sttService.Transcribe(c.Request.Context(), audioBytes)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"text": text,
	})
}

