package helpers

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers/memory"
	"Familia/internal/helpers/workspace"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image/png"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/kbinani/screenshot"
	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

func init() {
	workspace.ExtractDocumentText = ExtractDocumentBytesText
}

type ToolHandlerFunc func(argumentsJSON string) string

var (
	toolRegistryMu sync.RWMutex
	toolRegistry   = make(map[string]ToolHandlerFunc)
)

func RegisterTool(name string, handler ToolHandlerFunc) {
	clean := strings.TrimSpace(name)
	if clean == "" || handler == nil {
		return
	}
	toolRegistryMu.Lock()
	defer toolRegistryMu.Unlock()
	toolRegistry[clean] = handler
}

func HasRegisteredTool(name string) bool {
	toolRegistryMu.RLock()
	defer toolRegistryMu.RUnlock()
	_, ok := toolRegistry[strings.TrimSpace(name)]
	return ok
}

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

func NormalizeURL(raw string, fallback string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		trimmed = fallback
	}
	if trimmed != "" && !strings.HasPrefix(trimmed, "http://") && !strings.HasPrefix(trimmed, "https://") {
		trimmed = "http://" + trimmed
	}
	return strings.TrimRight(trimmed, "/")
}

func ResolveToolPathArg(path, filePath, filepathAlias, filename string) string {
	for _, candidate := range []string{path, filePath, filepathAlias, filename} {
		if strings.TrimSpace(candidate) != "" {
			return candidate
		}
	}
	return ""
}

func ExecuteTool(toolCall dto.ToolCall) string {
	toolRegistryMu.RLock()
	handler, registered := toolRegistry[toolCall.Function.Name]
	toolRegistryMu.RUnlock()
	if registered {
		return handler(toolCall.Function.Arguments)
	}

	cfg := internal.GetConfig()
	searchURL := NormalizeURL(cfg.SearchServerURL, "http://localhost:8082")

	switch toolCall.Function.Name {
	case "read_memory":
		if cfg != nil && !cfg.MemoryEnabled {
			return "Local memory is currently disabled in Settings -> General."
		}
		var args struct {
			Query string `json:"query"`
		}
		if strings.TrimSpace(toolCall.Function.Arguments) != "" {
			_ = json.Unmarshal([]byte(toolCall.Function.Arguments), &args)
		}
		baseDir, err := memory.GetBaseDir()
		if err != nil {
			return "Error locating memory folder: " + err.Error()
		}
		out, err := memory.ReadMemory(baseDir, args.Query)
		if err != nil {
			return "Error reading local memory: " + err.Error()
		}
		return out

	case "take_screenshot":
		bounds := screenshot.GetDisplayBounds(0)
		img, err := screenshot.CaptureRect(bounds)
		if err != nil {
			return "Error taking screenshot: " + err.Error()
		}
		var buf bytes.Buffer
		if err := png.Encode(&buf, img); err != nil {
			fmt.Println("PNG Encode Error:", err)
			return "Error encoding screenshot"
		}
		return base64.StdEncoding.EncodeToString(buf.Bytes())

	case "capture_webcam":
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

	case "web_search":
		var args map[string]string
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "error parsing search arguments"
		}
		query := args["query"]
		reqURL := fmt.Sprintf("%s/search?q=%s&format=json", searchURL, url.QueryEscape(query))
		res, err := defaultWebHTTPClient.Get(reqURL)
		if err != nil {
			return "Error connecting to search server: " + err.Error()
		}
		defer func() {
			if closeErr := res.Body.Close(); closeErr != nil {
				fmt.Println("Error closing response body:", closeErr)
			}
		}()

		if res.StatusCode != http.StatusOK {
			return fmt.Sprintf("error: search server returned status %d", res.StatusCode)
		}

		var searchData dto.SearxngResponse
		if err := json.NewDecoder(res.Body).Decode(&searchData); err != nil {
			return "error parsing search results: " + err.Error()
		}

		limit := min(len(searchData.Results), 5)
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

	case "web_fetch":
		var args struct {
			URL      string `json:"url"`
			MaxChars int    `json:"max_chars"`
		}
		if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
			return "error parsing web_fetch arguments: " + err.Error()
		}
		out, err := FetchWebPage(nil, args.URL, args.MaxChars)
		if err != nil {
			return "Error fetching webpage: " + err.Error()
		}
		return out

	case "select_focus_folder":
		var args struct {
			Action string `json:"action"`
		}
		if strings.TrimSpace(toolCall.Function.Arguments) != "" {
			if err := json.Unmarshal([]byte(toolCall.Function.Arguments), &args); err != nil {
				return "Error parsing select_focus_folder arguments: " + err.Error()
			}
		}
		res, err := workspace.SelectFocusFolder(args.Action)
		if err != nil {
			return "Error selecting focus folder: " + err.Error()
		}
		return res

	default:
		return "Unknown tool called"
	}
}
