package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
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

func (s *ChatService) getConfig() *internal.Config {
	if cfg := internal.GetConfig(); cfg != nil {
		return cfg
	}
	return s.cfg
}

func (s *ChatService) doRequest(payload dto.LLMRequest) (*dto.LLMResponse, error) {
	jsonBody, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()

	cfg := s.getConfig()
	endpointURL, _, apiKey := cfg.GetActiveLlmEndpoint()

	req, err := http.NewRequestWithContext(ctx, "POST", endpointURL, bytes.NewBuffer(jsonBody))
	if err != nil {
		return nil, err
	}

	req.Header.Set("Content-Type", "application/json")
	if strings.TrimSpace(apiKey) != "" {
		req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(apiKey))
	}

	client := &http.Client{Timeout: time.Minute}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("connection failed to %s: %w", endpointURL, err)
	}
	defer func() {
		err := resp.Body.Close()
		if err != nil {
			fmt.Println("Error closing response body:", err)
		}
	}()

	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("LLM API error (status %d) from %s: %s", resp.StatusCode, endpointURL, string(bodyBytes))
	}

	var llmResponse dto.LLMResponse
	if err := json.Unmarshal(bodyBytes, &llmResponse); err != nil {
		return nil, fmt.Errorf("failed to parse LLM response from %s: %w (body: %s)", endpointURL, err, string(bodyBytes))
	}

	if len(llmResponse.Choices) == 0 {
		return nil, fmt.Errorf("no choices returned from LLM (%s)", endpointURL)
	}

	return &llmResponse, nil
}

func (s *ChatService) FetchLLM(prompt string, imageBase64 string, documentBase64 string, documentName string, chatHistory []dto.Message) (string, error) {
	systemPrompt := internal.GetConfig().BuildSystemPrompt()

	messages := []dto.Message{
		{Role: "system", Content: systemPrompt},
	}
	messages = append(messages, chatHistory...)

	userPromptText := prompt
	if documentBase64 != "" {
		if documentName == "" {
			documentName = "document"
		}
		docText, err := helpers.ExtractDocumentText(documentBase64, documentName, 50000)
		if err != nil {
			fmt.Printf("Error extracting document text: %v\n", err)
			userPromptText = fmt.Sprintf("[Failed to read document '%s': %v]\n\n%s", documentName, err, userPromptText)
		} else {
			if strings.TrimSpace(userPromptText) == "" {
				userPromptText = "Please read, review, and summarize this document."
			}
			userPromptText = fmt.Sprintf("[Attached Document: %s]\n--- Document Content ---\n%s\n--- End Document Content ---\n\n%s", documentName, docText, userPromptText)
		}
	}

	var userContent any
	if imageBase64 != "" {
		userContent = []dto.MultimodalContent{
			{Type: "text", Text: userPromptText},
			{Type: "image_url", ImageURL: &dto.ImageURL{URL: imageBase64}},
		}
	} else {
		userContent = userPromptText
	}
	messages = append(messages, dto.Message{Role: "user", Content: userContent})

	fileBytes, err := os.ReadFile("tools/tools.json")
	if err != nil {
		helpers.EnsureToolsDirectory()
		fileBytes, err = os.ReadFile("tools/tools.json")
		if err != nil {
			fileBytes = helpers.GetDefaultToolsBytes()
		}
	}

	var tools []dto.Tool
	if err := json.Unmarshal(fileBytes, &tools); err != nil {
		_ = json.Unmarshal(helpers.GetDefaultToolsBytes(), &tools)
	}

	dynamicTools := GetDynamicToolService().MatchToolsForPrompt(prompt)
	if len(dynamicTools) > 0 {
		tools = append(tools, dynamicTools...)
	}

	cfg := s.getConfig()
	_, activeModel, _ := cfg.GetActiveLlmEndpoint()
	payload := dto.LLMRequest{
		Model:    activeModel,
		Messages: messages,
		Tools:    tools,
	}

	maxSteps := 5
	for step := 1; step <= maxSteps; step++ {
		resp, err := s.doRequest(payload)
		if err != nil {
			return "", err
		}

		responseMsg := resp.Choices[0].Message

		if len(responseMsg.ToolCalls) > 0 {
			payload.Messages = append(payload.Messages, responseMsg)

			for _, toolCall := range responseMsg.ToolCalls {
				var Result string
				if dynResult, handled := GetDynamicToolService().ExecuteDynamicTool(toolCall.Function.Name, toolCall.Function.Arguments); handled {
					Result = dynResult
				} else {
					Result = helpers.ExecuteTool(toolCall)
				}

				toolMessage := dto.Message{
					Role:       "tool",
					Content:    Result,
					ToolCallID: toolCall.ID,
				}

				isVisionTool := toolCall.Function.Name == "take_screenshot" || toolCall.Function.Name == "capture_webcam"
				isImageResult := isVisionTool && len(Result) > 100 && !strings.HasPrefix(Result, "Error") && !strings.HasPrefix(Result, "Webcam vision is currently disabled")

				if isImageResult {
					toolLabel := "Screenshot"
					textPrompt := "Here is the screenshot of the display."
					mimePrefix := "data:image/png;base64,"
					if toolCall.Function.Name == "capture_webcam" {
						toolLabel = "Webcam photo"
						textPrompt = "Here is what was captured from the webcam."
						mimePrefix = "data:image/jpeg;base64,"
					}

					toolMessage.Content = fmt.Sprintf("%s captured successfully.", toolLabel)
					payload.Messages = append(payload.Messages, toolMessage)

					for i, msg := range payload.Messages {
						if msg.Role == "user" {
							if multiContent, ok := msg.Content.([]dto.MultimodalContent); ok {
								for j, item := range multiContent {
									if item.Type == "image_url" && len(item.ImageURL.URL) > 100 {
										multiContent[j].ImageURL.URL = "data:image/jpeg;base64,[PREVIOUS_IMAGE_REMOVED]"
									}
								}
								payload.Messages[i].Content = multiContent
							}
						}
					}

					var finalURL string
					if strings.HasPrefix(Result, "data:") {
						finalURL = Result
					} else {
						finalURL = mimePrefix + Result
					}

					imageMessage := dto.Message{
						Role: "user",
						Content: []dto.MultimodalContent{
							{Type: "image_url", ImageURL: &dto.ImageURL{URL: finalURL}},
							{Type: "text", Text: textPrompt},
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
