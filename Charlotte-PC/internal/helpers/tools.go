package helpers

import (
	"Charlotte/internal/dto"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image/png"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/kbinani/screenshot"
)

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
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			title := args["title"]
			content := args["content"]
			folderPath := filepath.Join(".", "memories")
			if err := os.MkdirAll(folderPath, 0755); err != nil {
				fmt.Println("failed to create folder")
			}
			
			if !strings.HasSuffix(title, ".txt") {
				title += ".txt"
			}
			path := filepath.Join(folderPath, title)
			if err := os.WriteFile(path, []byte(content), 0755); err != nil {
				return "Error saving memory: " + err.Error()
			}
			fmt.Println("Saved memory to:", path)
			return fmt.Sprintf("Memory '%s' saved successfully.", title)
		}
		return "Error parsing memory arguments"

	case "read_memory":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			query := args["query"]
			folderPath := filepath.Join(".", "memories")
			files, err := os.ReadDir(folderPath)
			if err != nil {
				return "Error reading memories directory"
			}
			
			var results []string
			for _, file := range files {
				if !file.IsDir() && strings.Contains(strings.ToLower(file.Name()), strings.ToLower(query)) {
					content, err := os.ReadFile(filepath.Join(folderPath, file.Name()))
					if err == nil {
						results = append(results, fmt.Sprintf("--- %s ---\n%s\n", file.Name(), string(content)))
					}
				}
			}
			if len(results) > 0 {
				return strings.Join(results, "\n")
			}
			return "No memory found matching query: " + query
		}
		return "Error parsing query"

	case "update_memory":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			title := args["title"]
			newContent := args["new_content"]
			mode := args["mode"]
			
			if !strings.HasSuffix(title, ".txt") {
				title += ".txt"
			}
			path := filepath.Join(".", "memories", title)
			
			if mode == "overwrite" {
				if err := os.WriteFile(path, []byte(newContent), 0755); err != nil {
					return "Error updating memory: " + err.Error()
				}
				return fmt.Sprintf("Memory '%s' overwritten successfully.", title)
			} else if mode == "append" {
				file, err := os.OpenFile(path, os.O_APPEND|os.O_WRONLY, 0755)
				if err != nil {
					return "Error opening memory to append: " + err.Error()
				}
				defer file.Close()
				if _, err = file.WriteString("\n" + newContent); err != nil {
					return "Error appending to memory: " + err.Error()
				}
				return fmt.Sprintf("Memory '%s' appended successfully.", title)
			}
			return "Unknown update mode"
		}
		return "Error parsing update arguments"

	case "remove_memory":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			title := args["title"]
			if !strings.HasSuffix(title, ".txt") {
				title += ".txt"
			}
			folderPath := filepath.Join(".", "memories")
			trashPath := filepath.Join(folderPath, "trash")
			os.MkdirAll(trashPath, 0755)
			
			file := filepath.Join(folderPath, title)
			trash := filepath.Join(trashPath, title)
			
			if err := os.Rename(file, trash); err != nil {
				return "Error removing memory: " + err.Error()
			}
			return fmt.Sprintf("Memory '%s' moved to trash.", title)
		}
		return "Error parsing remove arguments"

	default:
		return "Unknown tool called"
	}
}
