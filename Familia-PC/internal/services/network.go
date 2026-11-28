package services

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type activeInviteState struct {
	secret    string
	expiresAt time.Time
}

type NetworkStatus struct {
	AgentName     string           `json:"agentName"`
	DeviceName    string           `json:"deviceName"`
	TailscaleIP   string           `json:"tailscaleIp"`
	P2PPort       int              `json:"p2pPort"`
	Listening     bool             `json:"listening"`
	ListeningAddr string           `json:"listeningAddr,omitempty"`
	Peers         []dto.PeerStatus `json:"peers"`
	ErrorMessage  string           `json:"errorMessage,omitempty"`
}

type NetworkService struct {
	cfg               *internal.Config
	followGlobalCfg   bool
	peersFile         string
	httpClient        *http.Client
	detectTailscaleIP func() (string, error)
	nowFn             func() time.Time

	mu              sync.Mutex
	appCtx          context.Context
	frontendReady   bool
	pendingPayloads []map[string]any
	tailscaleIP     string
	listeningAddr   string
	listenerError   string
	httpServer      *http.Server
	activeInvite    *activeInviteState
}

func NewNetworkService(cfg *internal.Config) *NetworkService {
	if cfg == nil {
		return &NetworkService{
			cfg:             internal.GetConfig(),
			followGlobalCfg: true,
			peersFile:       helpers.PeersFileName,
			pendingPayloads: make([]map[string]any, 0),
		}
	}
	return &NetworkService{
		cfg:             cfg,
		followGlobalCfg: cfg == internal.AppConfig,
		peersFile:       helpers.PeersFileName,
		pendingPayloads: make([]map[string]any, 0),
	}
}

func (s *NetworkService) getConfig() *internal.Config {
	if s.followGlobalCfg {
		if cfg := internal.GetConfig(); cfg != nil {
			return cfg
		}
	}
	if s.cfg != nil {
		return s.cfg
	}
	return internal.GetConfig()
}

func (s *NetworkService) getPeersFile() string {
	if strings.TrimSpace(s.peersFile) == "" {
		return helpers.PeersFileName
	}
	return s.peersFile
}

func (s *NetworkService) getTailscaleIPFn() (string, error) {
	if s.detectTailscaleIP != nil {
		return s.detectTailscaleIP()
	}
	return helpers.GetTailscaleIP()
}

func (s *NetworkService) now() time.Time {
	if s.nowFn != nil {
		return s.nowFn()
	}
	return time.Now()
}

func (s *NetworkService) emitEvent(name string, payload any) {
	s.mu.Lock()
	ctx := s.appCtx
	s.mu.Unlock()
	if ctx == nil {
		ctx = internal.AppCtx
	}
	if ctx != nil {
		wailsRuntime.EventsEmit(ctx, name, payload)
	}
}

func (s *NetworkService) StartLifecycle(ctx context.Context) {
	s.mu.Lock()
	s.appCtx = ctx
	s.mu.Unlock()

	if ctx != nil {
		wailsRuntime.EventsOn(ctx, "frontend_network_ready", func(optionalData ...interface{}) {
			s.FlushPendingPrompts()
		})
	}

	go func() {
		log.Println("[Network] Starting decentralized Familia P2P network...")
		if err := s.ensureListener(); err != nil {
			log.Printf("[Network] P2P listener waiting: %v", err)
		}
	}()
}

// Stop shuts down the local P2P HTTP listener cleanly.
func (s *NetworkService) Stop() {
	s.mu.Lock()
	srv := s.httpServer
	s.httpServer = nil
	s.listeningAddr = ""
	s.mu.Unlock()

	if srv != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
	}
}

func (s *NetworkService) ensureListener() error {
	cfg := s.getConfig()
	port := cfg.GetP2PPort()

	tsIP, err := s.getTailscaleIPFn()
	if err != nil || strings.TrimSpace(tsIP) == "" {
		errMsg := "Tailscale IPv4 not detected. Connect Tailscale and click Refresh."
		if err != nil {
			errMsg = fmt.Sprintf("Tailscale not active (%v). Connect Tailscale and click Refresh.", err)
		}
		s.mu.Lock()
		prevSrv := s.httpServer
		s.httpServer = nil
		s.tailscaleIP = ""
		s.listeningAddr = ""
		s.listenerError = errMsg
		s.mu.Unlock()
		if prevSrv != nil {
			ctx, cancel := context.WithTimeout(context.Background(), time.Second)
			_ = prevSrv.Shutdown(ctx)
			cancel()
		}
		return fmt.Errorf("%s", errMsg)
	}

	targetAddr := net.JoinHostPort(tsIP, strconv.Itoa(port))

	s.mu.Lock()
	if s.httpServer != nil && s.listeningAddr == targetAddr {
		s.listenerError = ""
		s.mu.Unlock()
		return nil
	}
	prevSrv := s.httpServer
	s.httpServer = nil
	s.listeningAddr = ""
	s.mu.Unlock()

	if prevSrv != nil {
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		_ = prevSrv.Shutdown(ctx)
		cancel()
	}

	ln, err := net.Listen("tcp", targetAddr)
	if err != nil {
		errMsg := fmt.Sprintf("failed to listen on %s: %v", targetAddr, err)
		s.mu.Lock()
		s.tailscaleIP = tsIP
		s.listenerError = errMsg
		s.mu.Unlock()
		return fmt.Errorf("%s", errMsg)
	}

	srv := &http.Server{
		Addr:              targetAddr,
		Handler:           s.p2pHandler(),
		ReadHeaderTimeout: 5 * time.Second,
	}

	s.mu.Lock()
	s.tailscaleIP = tsIP
	s.listeningAddr = targetAddr
	s.listenerError = ""
	s.httpServer = srv
	s.mu.Unlock()

	log.Printf("[Network] Decentralized P2P node listening on http://%s (agent=%s)", targetAddr, cfg.GetAgentName())

	go func(server *http.Server, listener net.Listener) {
		if serveErr := server.Serve(listener); serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
			log.Printf("[Network] P2P HTTP server error: %v", serveErr)
			s.mu.Lock()
			if s.httpServer == server {
				s.httpServer = nil
				s.listeningAddr = ""
				s.listenerError = serveErr.Error()
			}
			s.mu.Unlock()
		}
	}(srv, ln)

	return nil
}

func (s *NetworkService) p2pHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/p2p/pair", s.handleP2PPair)
	mux.HandleFunc("/p2p/ping", s.handleP2PPing)
	mux.HandleFunc("/p2p/message", s.handleP2PMessage)
	return mux
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *NetworkService) authenticatePeer(r *http.Request) (*dto.PeerConfig, int, string) {
	token := helpers.ExtractBearerToken(r.Header.Get("Authorization"))
	if token == "" {
		return nil, http.StatusUnauthorized, "missing bearer token"
	}
	peer, err := helpers.FindPeerByInboundTokenInFile(s.getPeersFile(), token)
	if err != nil {
		return nil, http.StatusInternalServerError, "failed reading peer store"
	}
	if peer == nil {
		return nil, http.StatusUnauthorized, "invalid peer token"
	}
	return peer, http.StatusOK, ""
}

func (s *NetworkService) handleP2PPair(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	var req dto.P2PPairRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid pairing payload", http.StatusBadRequest)
		return
	}

	if strings.TrimSpace(req.AgentName) == "" || strings.TrimSpace(req.TailscaleIP) == "" || req.Port <= 0 || req.Port > 65535 || strings.TrimSpace(req.TokenForSelf) == "" {
		http.Error(w, "missing required pairing fields", http.StatusBadRequest)
		return
	}
	if net.ParseIP(strings.TrimSpace(req.TailscaleIP)) == nil {
		http.Error(w, "invalid peer IP address", http.StatusBadRequest)
		return
	}

	s.mu.Lock()
	invite := s.activeInvite
	now := s.now()
	if invite == nil || now.After(invite.expiresAt) {
		s.activeInvite = nil
		s.mu.Unlock()
		http.Error(w, "no active pairing invite (generate a new invite on target device)", http.StatusForbidden)
		return
	}
	if !helpers.ConstantTimeEqual(req.Secret, invite.secret) {
		s.mu.Unlock()
		http.Error(w, "invalid pairing secret", http.StatusUnauthorized)
		return
	}
	// Single-use invite: consume immediately upon verification.
	s.activeInvite = nil
	selfIP := s.tailscaleIP
	s.mu.Unlock()

	tokenForPeer, err := helpers.GenerateRandomToken(32)
	if err != nil {
		http.Error(w, "failed generating peer token", http.StatusInternalServerError)
		return
	}

	cfg := s.getConfig()
	if selfIP == "" {
		if detected, err := s.getTailscaleIPFn(); err == nil {
			selfIP = detected
		}
	}

	peer := dto.PeerConfig{
		AgentName:     strings.ToLower(strings.TrimSpace(req.AgentName)),
		DeviceName:    strings.TrimSpace(req.DeviceName),
		TailscaleIP:   strings.TrimSpace(req.TailscaleIP),
		Port:          req.Port,
		InboundToken:  tokenForPeer,
		OutboundToken: strings.TrimSpace(req.TokenForSelf),
		PairedAt:      now.Format(time.RFC3339),
	}
	if err := helpers.UpsertPairedPeerInFile(s.getPeersFile(), peer); err != nil {
		http.Error(w, "failed saving paired peer", http.StatusInternalServerError)
		return
	}

	log.Printf("[Network] Paired with peer '%s' (%s:%d)", peer.AgentName, peer.TailscaleIP, peer.Port)
	writeJSON(w, http.StatusOK, dto.P2PPairResponse{
		OK:           true,
		AgentName:    cfg.GetAgentName(),
		DeviceName:   cfg.GetDeviceName(),
		TailscaleIP:  selfIP,
		Port:         cfg.GetP2PPort(),
		TokenForPeer: tokenForPeer,
		Message:      "Paired successfully",
	})

	go s.emitEvent("network_peers_updated", nil)
}

func (s *NetworkService) handleP2PPing(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if _, statusCode, errMsg := s.authenticatePeer(r); statusCode != http.StatusOK {
		http.Error(w, errMsg, statusCode)
		return
	}

	cfg := s.getConfig()
	writeJSON(w, http.StatusOK, dto.P2PPingResponse{
		OK:         true,
		AgentName:  cfg.GetAgentName(),
		DeviceName: cfg.GetDeviceName(),
		Timestamp:  s.now().Format(time.RFC3339),
	})
}

func (s *NetworkService) handleP2PMessage(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	peer, statusCode, errMsg := s.authenticatePeer(r)
	if statusCode != http.StatusOK {
		http.Error(w, errMsg, statusCode)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, helpers.MaxP2PMessageBytes+1024)
	bodyBytes, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "message payload too large or unreadable", http.StatusRequestEntityTooLarge)
		return
	}

	var req dto.P2PMessageRequest
	if err := json.Unmarshal(bodyBytes, &req); err != nil {
		http.Error(w, "invalid JSON message payload", http.StatusBadRequest)
		return
	}

	content := strings.TrimSpace(req.Content)
	if content == "" {
		http.Error(w, "message content cannot be empty", http.StatusBadRequest)
		return
	}
	if len(content) > helpers.MaxP2PMessageBytes {
		http.Error(w, "message exceeds maximum allowed length", http.StatusRequestEntityTooLarge)
		return
	}

	cfg := s.getConfig()
	prompt, displayLabel := helpers.FormatIncomingPeerPrompt(
		peer.AgentName,
		content,
		s.now().Format("15:04"),
		cfg.GetUserName(),
	)

	log.Printf("[Network] Received direct P2P message from '%s' (%s): %s", peer.AgentName, peer.TailscaleIP, content)
	s.emitOrQueuePrompt(map[string]any{
		"prompt":       prompt,
		"displayLabel": displayLabel,
		"sender":       peer.AgentName,
		"isBatch":      false,
		"batchIndex":   1,
		"totalBatches": 1,
		"messageCount": 1,
	})

	writeJSON(w, http.StatusOK, dto.P2PMessageResponse{
		OK:          true,
		DeliveredTo: cfg.GetAgentName(),
		Message:     "Message delivered",
	})
}

func (s *NetworkService) emitOrQueuePrompt(payload map[string]any) {
	s.mu.Lock()
	ready := s.frontendReady
	ctx := s.appCtx
	if !ready {
		s.pendingPayloads = append(s.pendingPayloads, payload)
		s.mu.Unlock()
		return
	}
	s.mu.Unlock()

	if ctx == nil {
		ctx = internal.AppCtx
	}
	if ctx != nil {
		wailsRuntime.EventsEmit(ctx, "incoming_network_prompt", payload)
	}
}

func (s *NetworkService) FlushPendingPrompts() {
	s.mu.Lock()
	s.frontendReady = true
	if len(s.pendingPayloads) == 0 {
		s.mu.Unlock()
		return
	}
	toSend := make([]map[string]any, len(s.pendingPayloads))
	copy(toSend, s.pendingPayloads)
	s.pendingPayloads = s.pendingPayloads[:0]
	ctx := s.appCtx
	s.mu.Unlock()

	if ctx == nil {
		ctx = internal.AppCtx
	}
	if ctx == nil {
		return
	}

	log.Printf("[Network] Delivering %d pending P2P prompt(s) to UI", len(toSend))
	for _, payload := range toSend {
		wailsRuntime.EventsEmit(ctx, "incoming_network_prompt", payload)
	}
}

func (s *NetworkService) GenerateInvite() (dto.InviteResult, error) {
	if err := s.ensureListener(); err != nil {
		return dto.InviteResult{}, err
	}

	secret, err := helpers.GenerateRandomToken(24)
	if err != nil {
		return dto.InviteResult{}, err
	}

	expiresAt := s.now().Add(helpers.InviteTTL)

	s.mu.Lock()
	selfIP := s.tailscaleIP
	s.activeInvite = &activeInviteState{
		secret:    secret,
		expiresAt: expiresAt,
	}
	s.mu.Unlock()

	cfg := s.getConfig()
	code, err := helpers.EncodeInviteCode(dto.InvitePayload{
		Version:     1,
		TailscaleIP: selfIP,
		Port:        cfg.GetP2PPort(),
		AgentName:   cfg.GetAgentName(),
		DeviceName:  cfg.GetDeviceName(),
		Secret:      secret,
		ExpiresAt:   expiresAt.Unix(),
	})
	if err != nil {
		return dto.InviteResult{}, err
	}

	return dto.InviteResult{
		Code:      code,
		ExpiresAt: expiresAt.Format(time.RFC3339),
	}, nil
}

func (s *NetworkService) PairWithInvite(rawCode string) (NetworkStatus, error) {
	invite, err := helpers.DecodeInviteCode(rawCode)
	if err != nil {
		return s.GetNetworkStatus(), err
	}
	if s.now().Unix() > invite.ExpiresAt {
		return s.GetNetworkStatus(), fmt.Errorf("invite code has expired; ask the other device to generate a new invite")
	}

	if err := s.ensureListener(); err != nil {
		return s.GetNetworkStatus(), err
	}

	s.mu.Lock()
	selfIP := s.tailscaleIP
	s.mu.Unlock()

	cfg := s.getConfig()
	selfPort := cfg.GetP2PPort()
	if invite.TailscaleIP == selfIP && invite.Port == selfPort {
		return s.GetNetworkStatus(), fmt.Errorf("cannot pair a device with itself")
	}

	tokenForSelf, err := helpers.GenerateRandomToken(32)
	if err != nil {
		return s.GetNetworkStatus(), err
	}

	pairResp, err := helpers.ExchangePairInvite(
		s.httpClient,
		*invite,
		cfg.GetAgentName(),
		cfg.GetDeviceName(),
		selfIP,
		selfPort,
		tokenForSelf,
	)
	if err != nil {
		return s.GetNetworkStatus(), err
	}

	peerAgent := strings.TrimSpace(pairResp.AgentName)
	if peerAgent == "" {
		peerAgent = invite.AgentName
	}
	peerDevice := strings.TrimSpace(pairResp.DeviceName)
	if peerDevice == "" {
		peerDevice = invite.DeviceName
	}

	peer := dto.PeerConfig{
		AgentName:     strings.ToLower(peerAgent),
		DeviceName:    peerDevice,
		TailscaleIP:   strings.TrimSpace(invite.TailscaleIP),
		Port:          invite.Port,
		InboundToken:  tokenForSelf,
		OutboundToken: strings.TrimSpace(pairResp.TokenForPeer),
		PairedAt:      s.now().Format(time.RFC3339),
	}
	if err := helpers.UpsertPairedPeerInFile(s.getPeersFile(), peer); err != nil {
		return s.GetNetworkStatus(), fmt.Errorf("failed saving paired peer: %w", err)
	}

	log.Printf("[Network] Successfully paired with '%s' (%s:%d)", peer.AgentName, peer.TailscaleIP, peer.Port)
	return s.GetNetworkStatus(), nil
}

func (s *NetworkService) RemovePeer(peerID string) (NetworkStatus, error) {
	removed, err := helpers.RemovePairedPeerFromFile(s.getPeersFile(), peerID)
	if err != nil {
		return s.GetNetworkStatus(), err
	}
	if !removed {
		return s.GetNetworkStatus(), fmt.Errorf("peer '%s' not found", peerID)
	}
	log.Printf("[Network] Removed paired peer '%s'", peerID)
	return s.GetNetworkStatus(), nil
}

func (s *NetworkService) GetTailscaleIP() string {
	s.mu.Lock()
	cached := s.tailscaleIP
	s.mu.Unlock()
	if cached != "" {
		return cached
	}
	if ip, err := s.getTailscaleIPFn(); err == nil {
		s.mu.Lock()
		s.tailscaleIP = ip
		s.mu.Unlock()
		return ip
	}
	return ""
}

func (s *NetworkService) GetNetworkStatus() NetworkStatus {
	cfg := s.getConfig()

	s.mu.Lock()
	tsIP := s.tailscaleIP
	listenAddr := s.listeningAddr
	listenErr := s.listenerError
	isListening := s.httpServer != nil
	s.mu.Unlock()

	if tsIP == "" {
		if ip, err := s.getTailscaleIPFn(); err == nil {
			tsIP = ip
		} else if listenErr == "" {
			listenErr = "Tailscale IPv4 not detected."
		}
	}

	peers, err := helpers.LoadPairedPeersFromFile(s.getPeersFile())
	if err != nil && listenErr == "" {
		listenErr = fmt.Sprintf("Failed loading peers: %v", err)
	}
	peerStatuses := helpers.CheckAllPeersStatus(s.httpClient, peers)

	return NetworkStatus{
		AgentName:     cfg.GetAgentName(),
		DeviceName:    cfg.GetDeviceName(),
		TailscaleIP:   tsIP,
		P2PPort:       cfg.GetP2PPort(),
		Listening:     isListening,
		ListeningAddr: listenAddr,
		Peers:         peerStatuses,
		ErrorMessage:  listenErr,
	}
}

func (s *NetworkService) RefreshNetwork() NetworkStatus {
	_ = s.ensureListener()
	return s.GetNetworkStatus()
}

func (s *NetworkService) SendMessage(receiver, content string) (string, error) {
	cfg := s.getConfig()
	return helpers.SendP2PMessageFromFile(s.getPeersFile(), s.httpClient, cfg.GetAgentName(), receiver, content)
}
