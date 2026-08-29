package main

import (
	"charlotte-server/memory"
	"charlotte-server/tts"
	"net/http"

	"github.com/gin-gonic/gin"
)


type Deps struct {
	tts *tts.TtsHandler
	mem *memory.MemoryHandler
}

func SetupV1Routes(r *gin.Engine, d Deps) {
	api := r.Group("/api")
	{
		api.GET("/ping", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"message": "Server is healthy"})
		})
		api.POST("/tts", d.tts.Generate)

		memory := api.Group("/memory")
		{
			memory.POST("/save", d.mem.SaveMem)
			memory.GET("/read", d.mem.ReadMem)
			memory.POST("/update", d.mem.UpdateMem)
			memory.POST("/delete", d.mem.DeleteMem)
		}
	}
}
