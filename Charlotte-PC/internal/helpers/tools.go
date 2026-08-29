package helpers

import (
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

	"github.com/kbinani/screenshot"
)

const serverURL = "http://[SERVER_IP]:8089"

func ExecuteTool(toolCall dto.ToolCall) string {
	switch toolCall.Function.Name {
	case "get_weather":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			location := args["location"]
			fmt.Println("EXECUTED TOOL: get_weather for", location)
			return fmt.Sprintf("The weather in %s is currently 72°F and sunny.", location)
		}
		return "Error parsing location"

	case "open_app":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			appName := args["app_name"]
			fmt.Println("EXECUTED TOOL: open_app for", appName)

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
		fmt.Println("EXECUTED TOOL: take_screenshot")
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
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			query := args["query"]
			endpoint := fmt.Sprintf("%s/api/memory/read?query=%s", serverURL, url.QueryEscape(query))
			resp, err := http.Get(endpoint)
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
		}
		return "Error parsing query"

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

	default:
		return "Unknown tool called"
	}
}
