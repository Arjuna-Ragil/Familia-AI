package memory

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

type MemoryHandler struct {
	Mem *MemoryServ
}

func NewMemoryHandler(mem *MemoryServ) *MemoryHandler {
	return &MemoryHandler{Mem: mem}
}

type MemoryRequest struct {
	Query   string `json:"query"`
	Title   string `json:"title"`
	Content string `json:"content"`
	Mode    string `json:"mode"`
}

func (h *MemoryHandler) SaveMem(c *gin.Context) {
	var req MemoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Wrong JSON Format"})
		return
	}
	if err := h.Mem.SaveMemory(req.Title, req.Content); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Memory saved successfully"})
}

func (h *MemoryHandler) ReadMem(c *gin.Context) {
	var req MemoryRequest
	err := c.ShouldBindJSON(&req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Wrong JSON Format"})
		return
	}
	res, err := h.Mem.GetMemory(req.Query)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Memory read successfully", "data": res})
}

func (h *MemoryHandler) UpdateMem(c *gin.Context) {
	var req MemoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Wrong JSON Format"})
		return
	}
	if err := h.Mem.UpdateMemory(req.Title, req.Content, req.Mode); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Memory updated successfully"})
}

func (h *MemoryHandler) DeleteMem(c *gin.Context) {
	var req MemoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Wrong JSON Format"})
		return
	}
	if err := h.Mem.DeleteMemory(req.Title); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Memory moved to trash successfully"})
}