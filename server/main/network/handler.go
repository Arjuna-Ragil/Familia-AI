package network

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"golang.org/x/net/websocket"
)

type NetHand struct {
	Serv *NetServ
}

func NewNetHand(serv *NetServ) *NetHand {
	return &NetHand{Serv: serv}
}

func (h *NetHand) AgentRegister(c *gin.Context) {
	var register AgentRegistration
	if err := c.ShouldBindJSON(&register); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	if err := h.Serv.AgentRegister(&register); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Agent Registered Successfully",
	})
}

func (h *NetHand) GetAgents(c *gin.Context) {
	agents, err := h.Serv.GetAgents()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"agents": agents,
	})
}

func (h *NetHand) SendMessage(c *gin.Context) {
	var message Message
	if err := c.ShouldBindJSON(&message); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	if err := h.Serv.SendMessage(&message); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Message Sent Successfully",
		"data":    message,
	})
}

func (h *NetHand) ReadMessage(c *gin.Context) {
	receiver := c.Query("receiver")
	if receiver == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "query parameter 'receiver' is required",
		})
		return
	}

	messages, err := h.Serv.ReadMessage(receiver)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"messages": messages,
	})
}

func (h *NetHand) ConnectWS(c *gin.Context) {
	agent := c.Query("agent")
	if agent == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "query parameter 'agent' is required",
		})
		return
	}

	wsServer := websocket.Server{
		Handshake: func(config *websocket.Config, req *http.Request) error {
			return nil
		},
		Handler: func(ws *websocket.Conn) {
			h.Serv.HandleWS(agent, ws)
		},
	}

	wsServer.ServeHTTP(c.Writer, c.Request)
}