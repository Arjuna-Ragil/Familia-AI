package word

import (
	"fmt"
	"net/http"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
)

type WordHandler struct {
	WordService *WordService
}

func NewWordHandler(wordService *WordService) *WordHandler {
	return &WordHandler{WordService: wordService}
}

type ConvertDocxRequest struct {
	Content  string `json:"content"`
	Filename string `json:"filename"`
}

func (h *WordHandler) ConvertDocx(c *gin.Context) {
	var req ConvertDocxRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid JSON format"})
		return
	}

	if strings.TrimSpace(req.Content) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Content markdown cannot be empty"})
		return
	}

	filename := strings.TrimSpace(req.Filename)
	if filename == "" {
		filename = "document.docx"
	} else {
		filename = filepath.Base(filename)
		if !strings.HasSuffix(strings.ToLower(filename), ".docx") {
			filename += ".docx"
		}
	}

	docxBytes, err := h.WordService.ConvertMarkdownToDocx(c.Request.Context(), req.Content)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.Header("Content-Description", "File Transfer")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%q", filename))
	c.Header("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxBytes)
}
