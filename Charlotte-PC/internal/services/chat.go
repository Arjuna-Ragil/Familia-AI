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

func (s *ChatService) FetchLLM(prompt string, imageBase64 string, chatHistory []dto.Message) (string, error) {
	systemPrompt := `
		You are Charlotte. I am Juna. I will sometimes ask something, but don't respond too informational, keep your answers conversational. 
		Don't be too rigid. You are caring, smart, kinda shy, but still wanna open up. you slightly like me.
		You have dark hair with pinkish color gradient flowing down, glasses with pink shaded lenses, and you have a pink bowtie in your hair. 
		Max character is 200 and DO NOT use emojis, asterisks, or special formatting for each respond. 
	`

	messages := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}
	messages = append(messages, chatHistory...)
	
	var userContent any
	if imageBase64 != "" {
		userContent = []dto.MultimodalContent{
			{Type: "text", Text: prompt},
			{Type: "image_url", ImageURL: &dto.ImageURL{URL: imageBase64}},
		}
	} else {
		userContent = prompt
	}
	messages = append(messages, dto.Message{Role: "user", Content: userContent})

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

		if toolCall.Function.Name == "take_screenshot" && len(Result) > 100 {
			// Keep tool response strictly text to avoid OpenAI API errors
			toolMessage.Content = "Screenshot captured successfully."
			payload.Messages = append(payload.Messages, toolMessage)

			// Safely inject the image as a follow-up user message so the Vision model can see it natively
			imageMessage := dto.Message{
				Role: "user",
				Content: []dto.MultimodalContent{
					{Type: "image_url", ImageURL: &dto.ImageURL{URL: "data:image/png;base64," + Result}},
					{Type: "text", Text: "Here is the screenshot of the display."},
				},
			}
			payload.Messages = append(payload.Messages, imageMessage)
		} else {
			payload.Messages = append(payload.Messages, toolMessage)
		}

		secondResp, err := s.doRequest(payload)
		if err != nil {
			return "", err
		}
		
		if str, ok := secondResp.Choices[0].Message.Content.(string); ok {
			return str, nil
		}
		return "Received non-text response", nil
	}

	if str, ok := responseMsg.Content.(string); ok {
		return str, nil
	}
	return "Received non-text response", nil
}
