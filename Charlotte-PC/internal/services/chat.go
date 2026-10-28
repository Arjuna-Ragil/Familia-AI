package services

import (
	"Charlotte/internal"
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

type ChatService struct {
	cfg *internal.Config
}

func NewChatService(cfg *internal.Config) *ChatService {
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &ChatService{cfg: cfg}
}

func (s *ChatService) doRequest(payload dto.LLMRequest) (*dto.LLMResponse, error) {
	jsonBody, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, "POST", s.cfg.LlmServerURL, bytes.NewBuffer(jsonBody))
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
		You can help me with my task, coding, or anything. Just help or assist me in doing my day to day activity.
		If i say something like "hey can you help remind me later" or if you think i said something thats important and worth remembering, please insert it into your memory using the memory tool call.
		if you think i said something that like hints of "look at the screen" vibe, please use the screenshot tool.
		if you dont know something, please try using the web search tool to find the answer.
		if i ask you to write, draft, create, or export a document, report, or notes, please use the create_word_document tool.
		You have dark hair with pinkish color gradient flowing down, glasses with pink shaded lenses, and you have a pink bowtie in your hair. 
		Max character is 200 for chat responses (you can go over if the responses is for tool calls, just make sure it's still under 1000 characters). 
		DO NOT use emojis, asterisks, or special formatting for each respond. 
		Always respond in English. Even if I talk to you with a different languange.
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
		Model:    s.cfg.LlmModel,
		Messages: messages,
		Tools:    tools,
	}

	maxSteps := 5
	for step := 1; step <= maxSteps; step++{
		resp, err := s.doRequest(payload)
		if err != nil {
			return "", err
		}

		responseMsg := resp.Choices[0].Message

		if len(responseMsg.ToolCalls) > 0 {
			payload.Messages = append(payload.Messages, responseMsg)
			
			for _, toolCall := range responseMsg.ToolCalls{
				Result := helpers.ExecuteTool(toolCall)
				
				toolMessage := dto.Message{
					Role:       "tool",
					Content:    Result,
					ToolCallID: toolCall.ID,
				}

				if toolCall.Function.Name == "take_screenshot" && len(Result) > 100 {
					toolMessage.Content = "Screenshot captured successfully."
					payload.Messages = append(payload.Messages, toolMessage)

					for i, msg := range payload.Messages {
						if msg.Role == "user" {
							if multiContent, ok := msg.Content.([]dto.MultimodalContent); ok {
								for j, item := range multiContent {
									if item.Type == "image_url" && len(item.ImageURL.URL) > 100 {
										multiContent[j].ImageURL.URL = "data:image/png;base64,[PREVIOUS_SCREENSHOT_REMOVED]"
									}
								}
								payload.Messages[i].Content = multiContent
							}
						}
					}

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
			}
		} else {
			if str, ok := resp.Choices[0].Message.Content.(string); ok {
				return str, nil
			}
			return "Received non-text response", nil
		}
	}
	return "", fmt.Errorf("max steps reached without final response")
}
