package main

import (
	"charlotte-server/memory"
	"charlotte-server/network"
	"charlotte-server/word"
	"net/http"

	"net/http/httputil"
	"net/url"

	"github.com/gin-gonic/gin"
)

type Deps struct {
	mem  *memory.MemoryHandler
	word *word.WordHandler
	net  *network.NetHand
}

func SetupV1Routes(r *gin.Engine, d Deps) {
	api := r.Group("/api")
	{
		api.GET("/ping", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"message": "Server is healthy"})
		})

		api.POST("/tts", func(c *gin.Context) {
			target, _ := url.Parse("http://charlotte-audio:8090")
			proxy := httputil.NewSingleHostReverseProxy(target)
			proxy.ServeHTTP(c.Writer, c.Request)
		})

		api.POST("/stt", func(c *gin.Context) {
			target, _ := url.Parse("http://charlotte-audio:8090")
			proxy := httputil.NewSingleHostReverseProxy(target)
			proxy.ServeHTTP(c.Writer, c.Request)
		})

		memory := api.Group("/memory")
		{
			memory.POST("/save", d.mem.SaveMem)
			memory.POST("/read", d.mem.ReadMem)
			memory.POST("/update", d.mem.UpdateMem)
			memory.POST("/delete", d.mem.DeleteMem)
		}

		wordGroup := api.Group("/word")
		{
			wordGroup.POST("/convert", d.word.ConvertDocx)
		}

		net := api.Group("/net")
		{
			net.POST("/register", d.net.AgentRegister)
			net.GET("/agents", d.net.GetAgents)
			net.POST("/messages", d.net.SendMessage)
			net.GET("/messages", d.net.ReadMessage)
			net.GET("/ws", d.net.ConnectWS)
		}
	}
}
