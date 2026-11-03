package helpers

import (
	"Charlotte/internal"
	"Charlotte/internal/dto"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image/png"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/kbinani/screenshot"
	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

func ExecuteTool(toolCall dto.ToolCall) string {
	cfg := internal.GetConfig()
	serverURL := cfg.BaseServerURL
	searchURL := cfg.SearchServerURL

	switch toolCall.Function.Name {
	case "get_weather":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			location := args["location"]
			return fmt.Sprintf("The weather in %s is currently 72°F and sunny.", location)
		}
		return "Error parsing location"

	case "open_app":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			appName := args["app_name"]

			fileBytes, err := os.ReadFile("tools/apps.json")
			if err != nil {
				return "Error: Could not read apps.json"
			}

			var apps map[string]string
			if err := json.Unmarshal(fileBytes, &apps); err != nil {
				return "Error parsing apps.json"
			}

			if appPath, exists := apps[appName]; exists {
				cmd := exec.Command("cmd", "/c", "start", "", appPath)
				if err := cmd.Start(); err != nil {
					return fmt.Sprintf("Error launching %s: %v", appName, err)
				}
				return fmt.Sprintf("Successfully opened %s for you.", appName)
			}

			return fmt.Sprintf("App %s is not installed or not in the dictionary.", appName)
		}
		return "Error parsing app name"

	case "take_screenshot":
		bounds := screenshot.GetDisplayBounds(0)
		img, err := screenshot.CaptureRect(bounds)
		if err != nil {
			return "Error taking screenshot: " + err.Error()
		}
		var buf bytes.Buffer
		err = png.Encode(&buf, img)
		if err != nil {
			fmt.Println("PNG Encode Error:", err)
			return "Error encoding screenshot"
		}
		return base64.StdEncoding.EncodeToString(buf.Bytes())

	case "save_memory":
		reqBody := []byte(toolCall.Function.Arguments)
		resp, err := http.Post(serverURL+"/api/memory/save", "application/json", bytes.NewBuffer(reqBody))
		if err != nil {
			return "Error connecting to memory server: " + err.Error()
		}
		defer func(){
			err := resp.Body.Close()
			if err != nil{
				fmt.Println("Error closing response body:", err)
			}
		}()
		
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != http.StatusOK {
			return "Server error: " + string(body)
		}
		return "Memory saved successfully: " + string(body)

	case "read_memory":
		reqBody := []byte(toolCall.Function.Arguments)
		resp, err := http.Post(serverURL+"/api/memory/read", "application/json", bytes.NewBuffer(reqBody))
		if err != nil {
			return "Error connecting to memory server: " + err.Error()
		}
		defer func(){
			err := resp.Body.Close()
			if err != nil{
				fmt.Println("Error closing response body:", err)
			}
		}()
		
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != http.StatusOK {
			return "Server error: " + string(body)
		}
		return string(body)

	case "update_memory":
		reqBody := []byte(toolCall.Function.Arguments)
		resp, err := http.Post(serverURL+"/api/memory/update", "application/json", bytes.NewBuffer(reqBody))
		if err != nil {
			return "Error connecting to memory server: " + err.Error()
		}
		defer func(){
			err := resp.Body.Close()
			if err != nil{
				fmt.Println("Error closing response body:", err)
			}
		}()
		
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != http.StatusOK {
			return "Server error: " + string(body)
		}
		return "Memory updated successfully: " + string(body)

	case "remove_memory":
		reqBody := []byte(toolCall.Function.Arguments)
		resp, err := http.Post(serverURL+"/api/memory/delete", "application/json", bytes.NewBuffer(reqBody))
		if err != nil {
			return "Error connecting to memory server: " + err.Error()
		}
		defer func(){
			err := resp.Body.Close()
			if err != nil{
				fmt.Println("Error closing response body:", err)
			}
		}()
		
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != http.StatusOK {
			return "Server error: " + string(body)
		}
		return "Memory removed successfully: " + string(body)

	case "web_search":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil{
			query := args["query"]
			url := fmt.Sprintf("%s/search?q=%s&format=json", searchURL, url.QueryEscape(query))
			res, err := http.Get(url)
			if err != nil {
				return "Error connecting to search server: " + err.Error()
			}
			defer func(){
				err := res.Body.Close()
				if err != nil{
					fmt.Println("Error closing response body:", err)
				}
			}()

			if res.StatusCode != http.StatusOK {
				return fmt.Sprintf("error: search server returned status %d", res.StatusCode)
			}

			var searchData dto.SearxngResponse
			if err := json.NewDecoder(res.Body).Decode(&searchData); err != nil {
				return "error parsing search results: " + err.Error()
			}

			limit := min(len(searchData.Results), 3)

			if limit == 0 {
				return "Did not find any sources related to query"
			}

			var resultText strings.Builder
			fmt.Fprintf(&resultText, "Search result for '%s':\n\n", query)

			for i := range limit {
				item := searchData.Results[i]
				fmt.Fprintf(&resultText, "%d. %s\nURL: %s\nDescription: %s\n\n", i+1, item.Title, item.URL, item.Content)
			}

			return resultText.String()
		}
		return "error parsing search arguments"

	case "create_word_document":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "Error parsing document arguments: " + err.Error()
		}

		filename := strings.TrimSpace(args["filename"])
		content := args["content"]

		if filename == "" {
			filename = "document"
		}
		filename = strings.TrimSuffix(filename, ".docx")
		filename = strings.TrimSuffix(filename, ".md")

		reqPayload := map[string]string{
			"filename": filename,
			"content":  content,
		}
		reqBytes, err := json.Marshal(reqPayload)
		if err != nil {
			return "Error encoding request to document server: " + err.Error()
		}

		resp, err := http.Post(serverURL+"/api/word/convert", "application/json", bytes.NewBuffer(reqBytes))
		if err != nil {
			return "Error connecting to document server: " + err.Error()
		}
		defer func() {
			_ = resp.Body.Close()
		}()

		if resp.StatusCode != http.StatusOK {
			body, _ := io.ReadAll(resp.Body)
			return fmt.Sprintf("Document server returned error (%d): %s", resp.StatusCode, string(body))
		}

		docBytes, err := io.ReadAll(resp.Body)
		if err != nil {
			return "Error reading document response: " + err.Error()
		}

		homeDir, err := os.UserHomeDir()
		if err != nil {
			homeDir = "."
		}
		targetDir := filepath.Join(homeDir, "Documents", "Charlotte")
		if err := os.MkdirAll(targetDir, 0755); err != nil {
			return "Error creating directory for documents: " + err.Error()
		}

		finalFileName := filename + ".docx"
		finalPath := filepath.Join(targetDir, finalFileName)

		if err := os.WriteFile(finalPath, docBytes, 0644); err != nil {
			return "Error saving document to file: " + err.Error()
		}

		if ctx := internal.AppCtx; ctx != nil {
			wailsRuntime.EventsEmit(ctx, "file_created", map[string]string{
				"fileName": finalFileName,
				"filePath": finalPath,
			})
		}

		return fmt.Sprintf("Document '%s' successfully created and saved at: %s", finalFileName, finalPath)

	case "send_message_to_agent":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "Error parsing send_message_to_agent arguments: " + err.Error()
		}

		receiver := args["receiver"]
		content := args["content"]

		resMsg, err := SendMessageToAgent(serverURL, AgentName, receiver, content)
		if err != nil {
			return "Error sending message to agent: " + err.Error()
		}
		return resMsg

	default:
		return "Unknown tool called"
	}
}
