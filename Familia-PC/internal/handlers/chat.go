package handlers

import (
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"Familia/internal/services"
)

type ChatHandler struct {
	ChatService *services.ChatService
}

func NewChatHandler(chatService *services.ChatService) *ChatHandler {
	return &ChatHandler{
		ChatService: chatService,
	}
}

func (h *ChatHandler) FetchLLM(prompt, imageBase64, documentBase64, documentName string, chatHistory []dto.Message) (dto.ChatResponse, error) {
	return h.ChatService.FetchLLM(prompt, imageBase64, documentBase64, documentName, chatHistory)
}

func (h *ChatHandler) CancelCurrentRequest() {
	if h.ChatService != nil {
		h.ChatService.CancelCurrentRequest()
	}
}

func (h *ChatHandler) ReceiveWebcamFrame(base64Data, errReason string) {
	helpers.SetWebcamResult(base64Data, errReason)
}
