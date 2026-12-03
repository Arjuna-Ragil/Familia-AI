package familianetwork

import (
	"Familia/internal/helpers"
	"encoding/json"
	"fmt"
	"os"
)

type OpenAppArgs struct {
	AppName string `json:"app_name"` // Application key configured in apps.json (e.g. "chrome", "steam")
}

func init() {
	helpers.RegisterTool("open_app", runOpenApp)
}

func runOpenApp(argumentsJSON string) string {
	var args OpenAppArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing app name"
	}

	appsPath := helpers.AppsFilePath()
	fileBytes, err := os.ReadFile(appsPath)
	if err != nil {
		helpers.EnsureToolsDirectory()
		fileBytes, err = os.ReadFile(appsPath)
		if err != nil {
			fileBytes = helpers.GetDefaultAppsBytes()
		}
	}

	var apps map[string]string
	if err := json.Unmarshal(fileBytes, &apps); err != nil {
		return "Error parsing apps.json"
	}

	if appPath, exists := apps[args.AppName]; exists {
		if err := helpers.LaunchApp(appPath); err != nil {
			return fmt.Sprintf("Error launching %s: %v", args.AppName, err)
		}
		return fmt.Sprintf("Successfully opened %s for you.", args.AppName)
	}

	return fmt.Sprintf("App %s is not installed or not in the dictionary.", args.AppName)
}
