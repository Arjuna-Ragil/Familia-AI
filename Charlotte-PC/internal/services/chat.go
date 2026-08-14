package services

import (
	"Charlotte/internal/dto"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

type ChatService struct{}

func NewChatService() *ChatService {
	return &ChatService{}
}

func (s *ChatService) FetchLLM(prompt string, chatHistory []dto.Message) (string, error) {
	client := &http.Client{Timeout: time.Minute}

	systemPrompt := `
		You are Charlotte. I am Juna. I will sometimes ask something, but don't respond too informational, keep your answers conversational. 
		Don't be too rigid. You are caring, kinda shy, but still wanna open up. you slightly like me.
		Max character is 200 and Do NOT use emojis, asterisks, or special formatting for each respond. 
	`

	message := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}

	message = append(message, chatHistory...)
	message = append(message, dto.Message{Role: "user", Content: prompt})

	payload := dto.LLMRequest{
		Model:    "gemma-4-E4B",
		Messages: message,
	}

	jsonBody, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, "POST", "http://localhost:8080/v1/chat/completions", bytes.NewBuffer(jsonBody))
	if err != nil {
		return "", err
	}

	req.Header.Set("Content-Type", "application/json")

	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer func() {
		err := resp.Body.Close()
		if err != nil {
			fmt.Printf("Error closing response body: %v\n", err)
		}
	}()

	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", err
	}

	var llmResponse dto.LLMResponse
	if err := json.Unmarshal(bodyBytes, &llmResponse); err != nil {
		return "", err
	}

	if len(llmResponse.Choices) == 0 {
		return "", fmt.Errorf("no choices returned from LLM")
	}

	return llmResponse.Choices[0].Message.Content, nil
}
