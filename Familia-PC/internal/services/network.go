package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"context"
	"fmt"
	"log"
	"net/url"
	"strings"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"golang.org/x/net/websocket"
)

type NetworkStatus struct {
	AgentName    string          `json:"agentName"`
	DeviceName   string          `json:"deviceName"`
	TailscaleIP  string          `json:"tailscaleIp"`
	ServerURL    string          `json:"serverUrl"`
	ServerOnline bool            `json:"serverOnline"`
	WsConnected  bool            `json:"wsConnected"`
	Agents       []dto.AgentInfo `json:"agents"`
	ErrorMessage string          `json:"errorMessage,omitempty"`
}

type NetworkService struct {
	cfg             *internal.Config
	mu              sync.Mutex
	frontendReady   bool
	pendingPayloads []map[string]any
	wsConnected     bool
	tailscaleIP     string
	activeWS        *websocket.Conn
	reconnectChan   chan struct{}
}

func NewNetworkService(cfg *internal.Config) *NetworkService {
	if cfg == nil {
		cfg = internal.GetConfig()
	}
	return &NetworkService{
		cfg:             cfg,
		pendingPayloads: make([]map[string]any, 0),
		wsConnected:     false,
		tailscaleIP:     "",
		activeWS:        nil,
		reconnectChan:   make(chan struct{}, 1),
	}
}

func (s *NetworkService) getConfig() *internal.Config {
	if cfg := internal.GetConfig(); cfg != nil {
		return cfg
	}
	return s.cfg
}

func (s *NetworkService) StartLifecycle(ctx context.Context) {
	if ctx != nil {
		wailsRuntime.EventsOn(ctx, "frontend_network_ready", func(optionalData ...interface{}) {
			s.FlushPendingPrompts()
		})
	}

	go func() {
		log.Println("[Network] Starting Familia-AI network...")

		cfg := s.getConfig()
		agentName := cfg.GetAgentName()
		deviceName := cfg.GetDeviceName()

		ip, err := helpers.RegisterAgent(cfg.BaseServerURL, agentName, deviceName)
		if err != nil {
			log.Printf("[Network] Warning: %v", err)
		} else {
			s.mu.Lock()
			s.tailscaleIP = ip
			s.mu.Unlock()
			log.Printf("[Network] Agent '%s' on '%s' registered to Familia-AI Central Network (Tailscale IP: %s)", agentName, deviceName, ip)
		}

		s.ProcessPendingInbox()
		s.ConnectWebSocket(ctx)
	}()
}

func (s *NetworkService) ProcessPendingInbox() {
	cfg := s.getConfig()
	agentName := cfg.GetAgentName()
	userName := cfg.GetUserName()

	messages, err := helpers.FetchInboxMessages(cfg.BaseServerURL, agentName)
	if err != nil {
		log.Printf("[Network] Failed to grab messages: %v", err)
		return
	}

	if len(messages) == 0 {
		log.Println("[Network] Inbox is empty, no pending messages.")
		return
	}

	chunks := helpers.ChunkNetworkMessages(messages, helpers.MaxInboxBatchSize)
	log.Printf("[Network] Found %d unread message in the inbox -> broken into %d batches (maks %d pesan/batch).",
		len(messages), len(chunks), helpers.MaxInboxBatchSize)

	for i, chunk := range chunks {
		prompt, displayLabel := helpers.FormatChunkPrompt(chunk, i+1, len(chunks), userName)
		payload := map[string]any{
			"prompt":       prompt,
			"displayLabel": displayLabel,
			"isBatch":      len(chunks) > 1 || len(chunk) > 1,
			"batchIndex":   i + 1,
			"totalBatches": len(chunks),
			"messageCount": len(chunk),
		}
		s.emitOrQueuePrompt(payload)
	}
}

func (s *NetworkService) sleepOrWake(d time.Duration) {
	select {
	case <-s.reconnectChan:
	case <-time.After(d):
	}
}

func (s *NetworkService) ReconnectWebSocket() {
	s.mu.Lock()
	if s.activeWS != nil {
		_ = s.activeWS.Close()
		s.activeWS = nil
	}
	s.wsConnected = false
	s.mu.Unlock()

	select {
	case s.reconnectChan <- struct{}{}:
	default:
	}
}

func (s *NetworkService) ConnectWebSocket(ctx context.Context) {
	for {
		if ctx != nil && ctx.Err() != nil {
			log.Println("[Network] Context closed, stopping WebSocket connection.")
			return
		}

		cfg := s.getConfig()
		agentName := cfg.GetAgentName()
		userName := cfg.GetUserName()
		baseURL := cfg.BaseServerURL

		wsURL, originURL, err := buildWSURL(baseURL, agentName)
		if err != nil {
			log.Printf("[Network] Failed to build WebSocket URL (%s): %v. Retrying in 5 seconds...", baseURL, err)
			s.sleepOrWake(5 * time.Second)
			continue
		}

		ws, err := websocket.Dial(wsURL, "", originURL)
		if err != nil {
			s.mu.Lock()
			s.wsConnected = false
			s.activeWS = nil
			s.mu.Unlock()
			if ctx != nil {
				wailsRuntime.EventsEmit(ctx, "network_ws_status", false)
			} else if internal.AppCtx != nil {
				wailsRuntime.EventsEmit(internal.AppCtx, "network_ws_status", false)
			}
			log.Printf("[Network] Failed to connect to WebSocket (%s): %v. Trying again in 5 seconds...", wsURL, err)
			s.sleepOrWake(5 * time.Second)
			continue
		}

		select {
		case <-s.reconnectChan:
		default:
		}

		s.mu.Lock()
		s.activeWS = ws
		s.wsConnected = true
		s.mu.Unlock()
		if ctx != nil {
			wailsRuntime.EventsEmit(ctx, "network_ws_status", true)
		} else if internal.AppCtx != nil {
			wailsRuntime.EventsEmit(internal.AppCtx, "network_ws_status", true)
		}

		log.Printf("[Network] Connected to Familia-AI Central Network (%s) -> Status: ONLINE", wsURL)

		for {
			var incomingMsg dto.NetworkMessage
			if err := websocket.JSON.Receive(ws, &incomingMsg); err != nil {
				s.mu.Lock()
				s.wsConnected = false
				s.activeWS = nil
				s.mu.Unlock()
				if ctx != nil {
					wailsRuntime.EventsEmit(ctx, "network_ws_status", false)
				} else if internal.AppCtx != nil {
					wailsRuntime.EventsEmit(internal.AppCtx, "network_ws_status", false)
				}
				log.Printf("[Network] WebSocket connection lost: %v. Trying again...", err)
				_ = ws.Close()
				break
			}

			if strings.TrimSpace(incomingMsg.Content) == "" {
				continue
			}

			log.Printf("[Network] Receive incoming message from '%s': %s", incomingMsg.Sender, incomingMsg.Content)
			prompt, displayLabel := helpers.FormatChunkPrompt([]dto.NetworkMessage{incomingMsg}, 1, 1, userName)
			payload := map[string]any{
				"prompt":       prompt,
				"displayLabel": displayLabel,
				"sender":       incomingMsg.Sender,
				"isBatch":      false,
				"batchIndex":   1,
				"totalBatches": 1,
				"messageCount": 1,
			}
			s.emitOrQueuePrompt(payload)
		}

		s.sleepOrWake(5 * time.Second)
	}
}

func (s *NetworkService) emitOrQueuePrompt(payload map[string]any) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.frontendReady && internal.AppCtx != nil {
		wailsRuntime.EventsEmit(internal.AppCtx, "incoming_network_prompt", payload)
	} else {
		s.pendingPayloads = append(s.pendingPayloads, payload)
	}
}

func (s *NetworkService) FlushPendingPrompts() {
	s.mu.Lock()
	s.frontendReady = true
	if len(s.pendingPayloads) == 0 || internal.AppCtx == nil {
		s.mu.Unlock()
		return
	}

	toSend := make([]map[string]any, len(s.pendingPayloads))
	copy(toSend, s.pendingPayloads)
	s.pendingPayloads = s.pendingPayloads[:0]
	s.mu.Unlock()

	log.Printf("[Network] Sending %d messages batch to llm", len(toSend))
	for _, payload := range toSend {
		wailsRuntime.EventsEmit(internal.AppCtx, "incoming_network_prompt", payload)
	}
}

func (s *NetworkService) GetAgents() ([]dto.AgentInfo, error) {
	return helpers.GetRegisteredAgents(s.getConfig().BaseServerURL)
}

func (s *NetworkService) GetTailscaleIP() string {
	s.mu.Lock()
	cached := s.tailscaleIP
	s.mu.Unlock()
	if cached != "" {
		return cached
	}
	if ip, err := helpers.GetTailscaleIP(); err == nil {
		s.mu.Lock()
		s.tailscaleIP = ip
		s.mu.Unlock()
		return ip
	}
	return ""
}

func (s *NetworkService) IsWsConnected() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.wsConnected
}

func (s *NetworkService) GetNetworkStatus() NetworkStatus {
	cfg := s.getConfig()
	agentName := cfg.GetAgentName()
	tsIP := s.GetTailscaleIP()
	wsConn := s.IsWsConnected()

	agents, err := helpers.GetRegisteredAgents(cfg.BaseServerURL)
	serverOnline := err == nil
	errMsg := ""
	if err != nil {
		errMsg = err.Error()
	}

	if wsConn && len(agents) > 0 {
		for i := range agents {
			if strings.EqualFold(agents[i].Name, agentName) {
				agents[i].Status = "online"
			}
		}
	}

	return NetworkStatus{
		AgentName:    agentName,
		DeviceName:   cfg.GetDeviceName(),
		TailscaleIP:  tsIP,
		ServerURL:    cfg.BaseServerURL,
		ServerOnline: serverOnline,
		WsConnected:  wsConn,
		Agents:       agents,
		ErrorMessage: errMsg,
	}
}

func (s *NetworkService) RefreshNetwork() NetworkStatus {
	cfg := s.getConfig()
	agentName := cfg.GetAgentName()
	deviceName := cfg.GetDeviceName()
	if ip, err := helpers.RegisterAgent(cfg.BaseServerURL, agentName, deviceName); err == nil {
		s.mu.Lock()
		s.tailscaleIP = ip
		s.mu.Unlock()
	}

	if !s.IsWsConnected() {
		s.ReconnectWebSocket()
		time.Sleep(300 * time.Millisecond)
	}

	return s.GetNetworkStatus()
}

func (s *NetworkService) ReconfigureNetwork(newServerURL string) NetworkStatus {
	cfg := s.getConfig()
	cleanedURL := strings.TrimSpace(newServerURL)
	if cleanedURL != "" {
		cfg.BaseServerURL = cleanedURL
	}

	agentName := cfg.GetAgentName()
	deviceName := cfg.GetDeviceName()

	if cfg.BaseServerURL != "" {
		if ip, err := helpers.RegisterAgent(cfg.BaseServerURL, agentName, deviceName); err == nil {
			s.mu.Lock()
			s.tailscaleIP = ip
			s.mu.Unlock()
			log.Printf("[Network] Agent '%s' on '%s' registered to %s (Tailscale IP: %s)", agentName, deviceName, cfg.BaseServerURL, ip)
		} else {
			log.Printf("[Network] Warning on reconfigure registration: %v", err)
		}
		go s.ProcessPendingInbox()
	}

	s.ReconnectWebSocket()
	time.Sleep(300 * time.Millisecond)

	return s.GetNetworkStatus()
}

func (s *NetworkService) SendMessage(receiver, content string) (string, error) {
	cfg := s.getConfig()
	return helpers.SendMessageToAgent(cfg.BaseServerURL, cfg.GetAgentName(), receiver, content)
}

func buildWSURL(baseServerURL, agentName string) (string, string, error) {
	trimmed := strings.TrimSpace(strings.TrimRight(baseServerURL, "/"))
	parsed, err := url.Parse(trimmed)
	if err != nil {
		return "", "", err
	}

	wsScheme := "ws"
	originScheme := "http"
	if parsed.Scheme == "https" || parsed.Scheme == "wss" {
		wsScheme = "wss"
		originScheme = "https"
	}

	wsURL := fmt.Sprintf("%s://%s/api/net/ws?agent=%s", wsScheme, parsed.Host, url.QueryEscape(agentName))
	originURL := fmt.Sprintf("%s://%s", originScheme, parsed.Host)
	return wsURL, originURL, nil
}
