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
		Don't be too rigid. You are caring, kinda shy, but still wanna open up. you slightly like me.
		Max character is 200 and Do NOT use emojis, asterisks, or special formatting for each respond. 
	`

	messages := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}
	messages = append(messages, chatHistory...)
	messages = append(messages, dto.Message{Role: "user", Content: prompt})

	tools := []dto.Tool{
		{
			Type: "function",
			Function: &dto.ToolFunction{
				Name:        "get_weather",
				Description: "Get the current weather in a given location.",
				Parameters: map[string]any{
					"type": "object",
					"properties": map[string]any{
						"location": map[string]any{
							"type":        "string",
							"description": "The city and country, e.g., Tokyo, Japan",
						},
					},
					"required": []string{"location"},
				},
			},
		},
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
		
		var weatherResult string
		
		if toolCall.Function.Name == "get_weather" {
			var args map[string]string
			if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
				location := args["location"]
				weatherResult = fmt.Sprintf("The weather in %s is currently 72°F and sunny.", location)
				fmt.Println("EXECUTED TOOL: get_weather for", location)
			} else {
				weatherResult = "Error parsing location"
			}
		} else {
			weatherResult = "Unknown tool called"
		}

		payload.Messages = append(payload.Messages, responseMsg)
		
		toolMessage := dto.Message{
			Role:       "tool",
			Content:    weatherResult,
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
