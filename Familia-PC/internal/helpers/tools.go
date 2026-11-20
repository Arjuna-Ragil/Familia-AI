package helpers

import (
	"Familia/internal"
	"Familia/internal/dto"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image/png"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/kbinani/screenshot"
	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type WebcamResult struct {
	Base64 string
	Error  string
}

var (
	webcamMu   sync.Mutex
	webcamChan chan WebcamResult
)

func SetWebcamResult(base64Data string, errReason string) {
	webcamMu.Lock()
	defer webcamMu.Unlock()
	if webcamChan != nil {
		select {
		case webcamChan <- WebcamResult{Base64: base64Data, Error: errReason}:
		default:
		}
	}
}

func normalizeURL(raw string, fallback string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		trimmed = fallback
	}
	if trimmed != "" && !strings.HasPrefix(trimmed, "http://") && !strings.HasPrefix(trimmed, "https://") {
		trimmed = "http://" + trimmed
	}
	return strings.TrimRight(trimmed, "/")
}

func resolveToolPathArg(path, filePath, filepathAlias, filename string) string {
	for _, candidate := range []string{path, filePath, filepathAlias, filename} {
		if strings.TrimSpace(candidate) != "" {
			return candidate
		}
	}
	return ""
}

func ExecuteTool(toolCall dto.ToolCall) string {
	cfg := internal.GetConfig()
	serverURL := normalizeURL(cfg.BaseServerURL, "http://localhost:8081")
	searchURL := normalizeURL(cfg.SearchServerURL, "http://localhost:8082")

	switch toolCall.Function.Name {
	case "open_app":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err == nil {
			appName := args["app_name"]

			fileBytes, err := os.ReadFile("tools/apps.json")
			if err != nil {
				EnsureToolsDirectory()
				fileBytes, err = os.ReadFile("tools/apps.json")
				if err != nil {
					fileBytes = GetDefaultAppsBytes()
				}
			}

			var apps map[string]string
			if err := json.Unmarshal(fileBytes, &apps); err != nil {
				return "Error parsing apps.json"
			}

			if appPath, exists := apps[appName]; exists {
				if err := LaunchApp(appPath); err != nil {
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

	case "capture_webcam":
		cfg := internal.GetConfig()
		if cfg != nil && !cfg.WebcamEnabled {
			return "Webcam vision is currently disabled by the user in Settings. Please ask the user to enable 'Allow Webcam Vision' in Settings -> General if they want you to see them."
		}

		ctx := internal.AppCtx
		if ctx == nil {
			return "Error: App context is not ready to access webcam."
		}

		resChan := make(chan WebcamResult, 1)
		webcamMu.Lock()
		webcamChan = resChan
		webcamMu.Unlock()

		defer func() {
			webcamMu.Lock()
			webcamChan = nil
			webcamMu.Unlock()
		}()

		wailsRuntime.EventsEmit(ctx, "request_webcam_frame")

		select {
		case res := <-resChan:
			if res.Error != "" {
				return "Error accessing webcam: " + res.Error
			}
			if len(res.Base64) < 100 {
				return "Error: received empty or invalid webcam image."
			}
			return res.Base64
		case <-time.After(7 * time.Second):
			return "Error: Webcam capture timed out or camera is unavailable."
		}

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

		targetDir, err := EnsureHomeWorkspaceDir()
		if err != nil {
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

		senderName := cfg.GetAgentName()
		resMsg, err := SendMessageToAgent(serverURL, senderName, receiver, content)
		if err != nil {
			return "Error sending message to agent: " + err.Error()
		}
		return resMsg

	case "list_workspace_files":
		var args struct {
			Path          string `json:"path"`
			FilePath      string `json:"file_path"`
			FilepathAlias string `json:"filepath"`
			MaxDepth      int    `json:"max_depth"`
		}
		if strings.TrimSpace(toolCall.Function.Arguments) != "" {
			if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
				return "Error parsing list_workspace_files arguments: " + err.Error()
			}
		}
		res, err := ListWorkspaceFiles(resolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, ""), args.MaxDepth)
		if err != nil {
			return "Error listing workspace files: " + err.Error()
		}
		return res

	case "read_workspace_file":
		var args struct {
			Path          string `json:"path"`
			FilePath      string `json:"file_path"`
			FilepathAlias string `json:"filepath"`
			Filename      string `json:"filename"`
			StartLine     int    `json:"start_line"`
			EndLine       int    `json:"end_line"`
		}
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "Error parsing read_workspace_file arguments: " + err.Error()
		}
		res, err := ReadWorkspaceFile(resolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, args.Filename), args.StartLine, args.EndLine)
		if err != nil {
			return "Error reading workspace file: " + err.Error()
		}
		return res

	case "search_workspace":
		var args struct {
			Query         string `json:"query"`
			Path          string `json:"path"`
			FilePath      string `json:"file_path"`
			FilepathAlias string `json:"filepath"`
		}
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "Error parsing search_workspace arguments: " + err.Error()
		}
		res, err := SearchWorkspace(args.Query, resolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, ""))
		if err != nil {
			return "Error searching workspace: " + err.Error()
		}
		return res

	case "write_workspace_file":
		var args struct {
			Path          string `json:"path"`
			FilePath      string `json:"file_path"`
			FilepathAlias string `json:"filepath"`
			Filename      string `json:"filename"`
			Content       string `json:"content"`
			Overwrite     bool   `json:"overwrite"`
		}
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "Error parsing write_workspace_file arguments: " + err.Error()
		}
		res, err := WriteWorkspaceFile(resolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, args.Filename), args.Content, args.Overwrite)
		if err != nil {
			return "Error writing workspace file: " + err.Error()
		}
		return res

	case "edit_workspace_file":
		var args struct {
			Path          string `json:"path"`
			FilePath      string `json:"file_path"`
			FilepathAlias string `json:"filepath"`
			Filename      string `json:"filename"`
			Target        string `json:"target"`
			Replacement   string `json:"replacement"`
			ReplaceAll    bool   `json:"replace_all"`
		}
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "Error parsing edit_workspace_file arguments: " + err.Error()
		}
		res, err := EditWorkspaceFile(resolveToolPathArg(args.Path, args.FilePath, args.FilepathAlias, args.Filename), args.Target, args.Replacement, args.ReplaceAll)
		if err != nil {
			return "Error editing workspace file: " + err.Error()
		}
		return res

	case "move_workspace_item":
		var args struct {
			Items       []WorkspaceMoveItem `json:"items"`
			Source      string              `json:"source"`
			Destination string              `json:"destination"`
			Overwrite   bool                `json:"overwrite"`
		}
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "Error parsing move_workspace_item arguments: " + err.Error()
		}
		if len(args.Items) == 0 && (strings.TrimSpace(args.Source) != "" || strings.TrimSpace(args.Destination) != "") {
			args.Items = []WorkspaceMoveItem{{Source: args.Source, Destination: args.Destination}}
		}
		res, err := MoveWorkspaceItems(args.Items, args.Overwrite)
		if err != nil {
			return "Error moving workspace item(s): " + err.Error()
		}
		return res

	case "delete_workspace_item":
		var args struct {
			Paths []string `json:"paths"`
			Path  string   `json:"path"`
		}
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "Error parsing delete_workspace_item arguments: " + err.Error()
		}
		if len(args.Paths) == 0 && strings.TrimSpace(args.Path) != "" {
			args.Paths = []string{args.Path}
		}
		res, err := DeleteWorkspaceItems(args.Paths)
		if err != nil {
			return "Error deleting workspace item(s): " + err.Error()
		}
		return res

	case "select_focus_folder":
		var args struct {
			Action string `json:"action"`
		}
		if strings.TrimSpace(toolCall.Function.Arguments) != "" {
			if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
				return "Error parsing select_focus_folder arguments: " + err.Error()
			}
		}
		res, err := SelectFocusFolder(args.Action)
		if err != nil {
			return "Error selecting focus folder: " + err.Error()
		}
		return res

	default:
		return "Unknown tool called"
	}
}
