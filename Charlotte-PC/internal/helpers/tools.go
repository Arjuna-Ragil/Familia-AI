package helpers

import (
	"Charlotte/internal/dto"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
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

	default:
		return "Unknown tool called"
	}
}
