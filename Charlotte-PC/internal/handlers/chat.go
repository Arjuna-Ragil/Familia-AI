package handlers

import (
	"Charlotte/internal/dto"
	"Charlotte/internal/services"
)

type ChatHandler struct {
	ChatService *services.ChatService
}

func NewChatHandler(chatService *services.ChatService) *ChatHandler {
	return &ChatHandler{
		ChatService: chatService,
	}
}

func (h *ChatHandler) FetchLLM(prompt, imageBase64, documentBase64, documentName string, chatHistory []dto.Message) (string, error) {
	return h.ChatService.FetchLLM(prompt, imageBase64, documentBase64, documentName, chatHistory)
}
