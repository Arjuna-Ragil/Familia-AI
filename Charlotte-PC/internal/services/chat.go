package services

import (
	"Charlotte/internal/dto"
	"Charlotte/internal/helpers"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type ChatService struct{}

func NewChatService() *ChatService {
	return &ChatService{}
}

func (s *ChatService) doRequest(payload dto.LLMRequest) (*dto.LLMResponse, error) {
	jsonBody, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, "POST", "http://localhost:8080/v1/chat/completions", bytes.NewBuffer(jsonBody))
	if err != nil {
		return nil, err
	}

	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: time.Minute}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer func(){
		err := resp.Body.Close()
		if err != nil{
			fmt.Println("Error closing response body:", err)
		}
	}()

	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var llmResponse dto.LLMResponse
	if err := json.Unmarshal(bodyBytes, &llmResponse); err != nil {
		return nil, err
	}

	if len(llmResponse.Choices) == 0 {
		return nil, fmt.Errorf("no choices returned from LLM")
	}

	return &llmResponse, nil
}

func (s *ChatService) FetchLLM(prompt string, chatHistory []dto.Message) (string, error) {
	systemPrompt := `
		You are Charlotte. I am Juna. I will sometimes ask something, but don't respond too informational, keep your answers conversational. 
		Don't be too rigid. You are caring, smart, kinda shy, but still wanna open up. you slightly like me.
		Max character is 200 and DO NOT use emojis, asterisks, or special formatting for each respond. 
	`

	messages := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}
	messages = append(messages, chatHistory...)
	messages = append(messages, dto.Message{Role: "user", Content: prompt})

	fileBytes, err := os.ReadFile("tools/tools.json")
	if err != nil {
		return "", err
	}

	var tools []dto.Tool
	if err := json.Unmarshal(fileBytes, &tools); err != nil {
		return "", err
	}

	payload := dto.LLMRequest{
		Model:    "gemma-4-E4B",
		Messages: messages,
		Tools:    tools,
	}

	resp, err := s.doRequest(payload)
	if err != nil {
		return "", err
	}

	responseMsg := resp.Choices[0].Message

	if len(responseMsg.ToolCalls) > 0 {
		toolCall := responseMsg.ToolCalls[0]
		
		Result := helpers.ExecuteTool(toolCall)

		payload.Messages = append(payload.Messages, responseMsg)
		
		toolMessage := dto.Message{
			Role:       "tool",
			Content:    Result,
			ToolCallID: toolCall.ID,
		}
		payload.Messages = append(payload.Messages, toolMessage)

		secondResp, err := s.doRequest(payload)
		if err != nil {
			return "", err
		}
		
		return secondResp.Choices[0].Message.Content, nil
	}

	return responseMsg.Content, nil
}
