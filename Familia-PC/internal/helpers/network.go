package helpers

import (
	"Familia/internal/dto"
	"bytes"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	PeersFileName      = "p2p_peers.json"
	InvitePrefix       = "familia-pair://"
	InviteTTL          = 5 * time.Minute
	MaxP2PMessageBytes = 32 * 1024
	DefaultPingTimeout = 1500 * time.Millisecond
	DefaultSendTimeout = 4 * time.Second
)

var peersFileMu sync.RWMutex

func DetectDevicePlatform() string {
	osName := runtime.GOOS
	switch osName {
	case "windows":
		osName = "windows"
	case "darwin":
		osName = "macos"
	case "linux":
		osName = "linux"
	}

	hostname, err := os.Hostname()
	if err == nil && hostname != "" {
		return fmt.Sprintf("desktop-%s (%s)", osName, hostname)
	}
	return fmt.Sprintf("desktop-%s", osName)
}

func GetDefaultAgentName(characterName string) string {
	cleaned := strings.ToLower(strings.TrimSpace(characterName))
	if cleaned != "" {
		return cleaned
	}
	return "familia"
}

// GetTailscaleIP returns the first active Tailscale IPv4 address (100.64.0.0/10).
func GetTailscaleIP() (string, error) {
	interfaces, err := net.Interfaces()
	if err != nil {
		return "", fmt.Errorf("failed to read network interface: %w", err)
	}

	for _, iface := range interfaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}

		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}

		for _, addr := range addrs {
			var ip net.IP
			switch v := addr.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}

			if ip == nil {
				continue
			}
			ipv4 := ip.To4()
			if ipv4 == nil {
				continue
			}

			if ipv4[0] == 100 && ipv4[1] >= 64 && ipv4[1] <= 127 {
				return ipv4.String(), nil
			}

			if strings.Contains(strings.ToLower(iface.Name), "tailscale") && ipv4[0] == 100 {
				return ipv4.String(), nil
			}
		}
	}

	return "", fmt.Errorf("didn't find Tailscale IP")
}

// GenerateRandomToken generates a cryptographically random hex token.
func GenerateRandomToken(numBytes int) (string, error) {
	if numBytes <= 0 {
		numBytes = 32
	}
	buf := make([]byte, numBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", fmt.Errorf("failed generating random token: %w", err)
	}
	return hex.EncodeToString(buf), nil
}

// ConstantTimeEqual compares two non-empty secret strings in constant time.
func ConstantTimeEqual(a, b string) bool {
	if a == "" || b == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

// ExtractBearerToken parses the bearer token from an HTTP Authorization header.
func ExtractBearerToken(authHeader string) string {
	trimmed := strings.TrimSpace(authHeader)
	if len(trimmed) < 7 || !strings.EqualFold(trimmed[:7], "Bearer ") {
		return ""
	}
	return strings.TrimSpace(trimmed[7:])
}

// EncodeInviteCode serializes an InvitePayload into a shareable familia-pair:// string.
func EncodeInviteCode(payload dto.InvitePayload) (string, error) {
	if payload.Version == 0 {
		payload.Version = 1
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return InvitePrefix + base64.RawURLEncoding.EncodeToString(raw), nil
}

// DecodeInviteCode parses and validates a familia-pair:// invite string.
func DecodeInviteCode(raw string) (*dto.InvitePayload, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, fmt.Errorf("invite code cannot be empty")
	}
	if !strings.HasPrefix(trimmed, InvitePrefix) {
		return nil, fmt.Errorf("invalid invite code format (must start with %s)", InvitePrefix)
	}

	encoded := strings.TrimPrefix(trimmed, InvitePrefix)
	jsonBytes, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		jsonBytes, err = base64.StdEncoding.DecodeString(encoded)
		if err != nil {
			return nil, fmt.Errorf("invalid invite code encoding: %w", err)
		}
	}

	var payload dto.InvitePayload
	if err := json.Unmarshal(jsonBytes, &payload); err != nil {
		return nil, fmt.Errorf("invalid invite code payload: %w", err)
	}
	if strings.TrimSpace(payload.TailscaleIP) == "" || payload.Port <= 0 || payload.Port > 65535 {
		return nil, fmt.Errorf("invite code contains invalid peer address")
	}
	if strings.TrimSpace(payload.AgentName) == "" || strings.TrimSpace(payload.Secret) == "" || payload.ExpiresAt <= 0 {
		return nil, fmt.Errorf("invite code is missing required fields")
	}
	return &payload, nil
}

func normalizePeerID(agentName, tailscaleIP string, port int) string {
	cleanAgent := strings.ToLower(strings.TrimSpace(agentName))
	if cleanAgent == "" {
		cleanAgent = "peer"
	}
	return fmt.Sprintf("%s@%s:%d", cleanAgent, strings.TrimSpace(tailscaleIP), port)
}

func resolvedPeersPath(path string) string {
	if strings.TrimSpace(path) == "" {
		return PeersFileName
	}
	return path
}

func readPeersLocked(path string) ([]dto.PeerConfig, error) {
	data, err := os.ReadFile(resolvedPeersPath(path))
	if err != nil {
		if os.IsNotExist(err) {
			return []dto.PeerConfig{}, nil
		}
		return nil, err
	}
	if len(bytes.TrimSpace(data)) == 0 {
		return []dto.PeerConfig{}, nil
	}
	var peers []dto.PeerConfig
	if err := json.Unmarshal(data, &peers); err != nil {
		return nil, err
	}
	return peers, nil
}

func writePeersLocked(path string, peers []dto.PeerConfig) error {
	if peers == nil {
		peers = []dto.PeerConfig{}
	}
	data, err := json.MarshalIndent(peers, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(resolvedPeersPath(path), data, 0600)
}

// LoadPairedPeersFromFile reads paired peers from the given JSON store.
func LoadPairedPeersFromFile(path string) ([]dto.PeerConfig, error) {
	peersFileMu.RLock()
	defer peersFileMu.RUnlock()
	return readPeersLocked(path)
}

// UpsertPairedPeerInFile adds or updates a paired peer record keyed by ID or endpoint.
func UpsertPairedPeerInFile(path string, peer dto.PeerConfig) error {
	if strings.TrimSpace(peer.ID) == "" {
		peer.ID = normalizePeerID(peer.AgentName, peer.TailscaleIP, peer.Port)
	}
	peer.AgentName = strings.TrimSpace(peer.AgentName)
	peer.DeviceName = strings.TrimSpace(peer.DeviceName)
	peer.TailscaleIP = strings.TrimSpace(peer.TailscaleIP)
	if peer.PairedAt == "" {
		peer.PairedAt = time.Now().Format(time.RFC3339)
	}

	peersFileMu.Lock()
	defer peersFileMu.Unlock()

	peers, err := readPeersLocked(path)
	if err != nil {
		return err
	}

	replaced := false
	for i := range peers {
		sameEndpoint := peers[i].TailscaleIP == peer.TailscaleIP && peers[i].Port == peer.Port
		if peers[i].ID == peer.ID || sameEndpoint {
			peers[i] = peer
			replaced = true
			break
		}
	}
	if !replaced {
		peers = append(peers, peer)
	}
	return writePeersLocked(path, peers)
}

// RemovePairedPeerFromFile deletes a peer by ID or agent name.
func RemovePairedPeerFromFile(path, peerID string) (bool, error) {
	target := strings.TrimSpace(peerID)
	if target == "" {
		return false, fmt.Errorf("peer ID cannot be empty")
	}

	peersFileMu.Lock()
	defer peersFileMu.Unlock()

	peers, err := readPeersLocked(path)
	if err != nil {
		return false, err
	}

	filtered := make([]dto.PeerConfig, 0, len(peers))
	removed := false
	for _, p := range peers {
		if p.ID == target || strings.EqualFold(p.AgentName, target) {
			removed = true
			continue
		}
		filtered = append(filtered, p)
	}
	if !removed {
		return false, nil
	}
	return true, writePeersLocked(path, filtered)
}

// FindPeerByInboundTokenInFile returns the paired peer whose inbound token matches token.
func FindPeerByInboundTokenInFile(path, token string) (*dto.PeerConfig, error) {
	if strings.TrimSpace(token) == "" {
		return nil, nil
	}
	peers, err := LoadPairedPeersFromFile(path)
	if err != nil {
		return nil, err
	}
	for i := range peers {
		if ConstantTimeEqual(peers[i].InboundToken, token) {
			match := peers[i]
			return &match, nil
		}
	}
	return nil, nil
}

// FindPeerByAgentNameInFile looks up a paired peer by agent name (case-insensitive) or peer ID.
func FindPeerByAgentNameInFile(path, receiver string) (*dto.PeerConfig, []dto.PeerConfig, error) {
	target := strings.TrimSpace(receiver)
	peers, err := LoadPairedPeersFromFile(path)
	if err != nil {
		return nil, nil, err
	}
	for i := range peers {
		if strings.EqualFold(peers[i].AgentName, target) || peers[i].ID == target {
			match := peers[i]
			return &match, peers, nil
		}
	}
	return nil, peers, nil
}

func peerBaseURL(ip string, port int) string {
	return "http://" + net.JoinHostPort(strings.TrimSpace(ip), strconv.Itoa(port))
}

// ExchangePairInvite sends a pairing handshake to an inviting peer over Tailscale.
func ExchangePairInvite(client *http.Client, invite dto.InvitePayload, selfAgent, selfDevice, selfIP string, selfPort int, tokenForSelf string) (*dto.P2PPairResponse, error) {
	if client == nil {
		client = &http.Client{Timeout: 5 * time.Second}
	}
	reqBody := dto.P2PPairRequest{
		Secret:       invite.Secret,
		AgentName:    selfAgent,
		DeviceName:   selfDevice,
		TailscaleIP:  selfIP,
		Port:         selfPort,
		TokenForSelf: tokenForSelf,
	}
	raw, err := json.Marshal(reqBody)
	if err != nil {
		return nil, err
	}

	endpoint := peerBaseURL(invite.TailscaleIP, invite.Port) + "/p2p/pair"
	resp, err := client.Post(endpoint, "application/json", bytes.NewReader(raw))
	if err != nil {
		return nil, fmt.Errorf("failed connecting to inviting peer (%s:%d): %w", invite.TailscaleIP, invite.Port, err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("peer rejected pairing (status %d): %s", resp.StatusCode, strings.TrimSpace(string(bodyBytes)))
	}

	var pairResp dto.P2PPairResponse
	if err := json.Unmarshal(bodyBytes, &pairResp); err != nil {
		return nil, fmt.Errorf("invalid pairing response from peer: %w", err)
	}
	if !pairResp.OK || strings.TrimSpace(pairResp.TokenForPeer) == "" {
		return nil, fmt.Errorf("peer returned incomplete pairing credentials")
	}
	return &pairResp, nil
}

// PingPeer checks real-time reachability and latency of a single paired peer.
func PingPeer(client *http.Client, peer dto.PeerConfig) dto.PeerStatus {
	status := dto.PeerStatus{
		ID:          peer.ID,
		AgentName:   peer.AgentName,
		DeviceName:  peer.DeviceName,
		TailscaleIP: peer.TailscaleIP,
		Port:        peer.Port,
		Status:      "offline",
	}

	if client == nil {
		client = &http.Client{Timeout: DefaultPingTimeout}
	}

	endpoint := peerBaseURL(peer.TailscaleIP, peer.Port) + "/p2p/ping"
	req, err := http.NewRequest(http.MethodGet, endpoint, nil)
	if err != nil {
		status.Error = err.Error()
		return status
	}
	req.Header.Set("Authorization", "Bearer "+peer.OutboundToken)

	start := time.Now()
	resp, err := client.Do(req)
	latency := time.Since(start).Milliseconds()
	if err != nil {
		status.Error = err.Error()
		return status
	}
	defer func() {
		_ = resp.Body.Close()
	}()
	_, _ = io.Copy(io.Discard, resp.Body)

	if resp.StatusCode == http.StatusOK {
		status.Status = "online"
		status.LatencyMs = latency
		return status
	}
	if resp.StatusCode == http.StatusUnauthorized {
		status.Error = "unauthorized (peer may have unpaired)"
		return status
	}
	status.Error = fmt.Sprintf("HTTP %d", resp.StatusCode)
	return status
}

// CheckAllPeersStatus pings all paired peers concurrently and returns their statuses in order.
func CheckAllPeersStatus(client *http.Client, peers []dto.PeerConfig) []dto.PeerStatus {
	results := make([]dto.PeerStatus, len(peers))
	if len(peers) == 0 {
		return results
	}

	var wg sync.WaitGroup
	for i := range peers {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			results[idx] = PingPeer(client, peers[idx])
		}(i)
	}
	wg.Wait()
	return results
}

// SendP2PMessageToPeer directly delivers a prompt message to a paired peer (fail-fast, no offline queue).
func SendP2PMessageToPeer(client *http.Client, peer dto.PeerConfig, content string) (string, error) {
	if client == nil {
		client = &http.Client{Timeout: DefaultSendTimeout}
	}

	payload := dto.P2PMessageRequest{Content: content}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("failed to marshal P2P message: %w", err)
	}

	endpoint := peerBaseURL(peer.TailscaleIP, peer.Port) + "/p2p/message"
	req, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(raw))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+peer.OutboundToken)

	resp, err := client.Do(req)
	if err != nil {
		return fmt.Sprintf("Failed to send message: agent '%s' (%s:%d) is offline or unreachable.", peer.AgentName, peer.TailscaleIP, peer.Port), nil
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode == http.StatusUnauthorized {
		return fmt.Sprintf("Failed to send message: agent '%s' rejected authentication token (this device may have been unpaired).", peer.AgentName), nil
	}
	if resp.StatusCode != http.StatusOK {
		return fmt.Sprintf("Failed to send message: agent '%s' returned status %d (%s).", peer.AgentName, resp.StatusCode, strings.TrimSpace(string(bodyBytes))), nil
	}

	return fmt.Sprintf("Message delivered directly to agent '%s' (%s:%d) [status: online].", peer.AgentName, peer.TailscaleIP, peer.Port), nil
}

// SendP2PMessageFromFile validates inputs, looks up the peer in peersPath, and sends the direct message.
func SendP2PMessageFromFile(peersPath string, client *http.Client, selfAgent, receiver, content string) (string, error) {
	receiverClean := strings.TrimSpace(receiver)
	contentClean := strings.TrimSpace(content)

	if receiverClean == "" {
		return "", fmt.Errorf("receiver agent name cannot be empty")
	}
	if contentClean == "" {
		return "", fmt.Errorf("content cannot be empty")
	}
	if selfAgent != "" && strings.EqualFold(receiverClean, selfAgent) {
		return "", fmt.Errorf("cannot send network message to self (%s)", selfAgent)
	}

	matchedPeer, allPeers, err := FindPeerByAgentNameInFile(peersPath, receiverClean)
	if err != nil {
		return "", fmt.Errorf("failed reading paired peers: %w", err)
	}
	if matchedPeer == nil {
		if len(allPeers) == 0 {
			return fmt.Sprintf("Failed to send message: Agent '%s' is not paired, and no paired peers exist yet. Pair devices in Settings > Familia Network first.", receiverClean), nil
		}
		names := make([]string, 0, len(allPeers))
		for _, p := range allPeers {
			names = append(names, fmt.Sprintf("%s (%s:%d)", p.AgentName, p.TailscaleIP, p.Port))
		}
		return fmt.Sprintf("Failed to send message: Agent '%s' is not in paired peers. Paired agents: %s.", receiverClean, strings.Join(names, ", ")), nil
	}

	return SendP2PMessageToPeer(client, *matchedPeer, contentClean)
}

// SendP2PMessage sends a direct P2P message using the default peer store file.
func SendP2PMessage(selfAgent, receiver, content string) (string, error) {
	return SendP2PMessageFromFile(PeersFileName, nil, selfAgent, receiver, content)
}

// FormatIncomingPeerPrompt wraps an incoming direct P2P message into a chat prompt and concise UI label.
func FormatIncomingPeerPrompt(senderAgent, content, timestamp, optionalUserName string) (string, string) {
	targetUser := strings.TrimSpace(optionalUserName)
	if targetUser == "" {
		targetUser = "User"
	}

	timeInfo := ""
	if strings.TrimSpace(timestamp) != "" {
		timeInfo = fmt.Sprintf(" (%s)", strings.TrimSpace(timestamp))
	}

	prompt := fmt.Sprintf(
		"[Incoming Network Message from sister agent '%s'%s]:\n\"%s\"\n\nPlease inform %s about this message from %s, or execute the task if %s asked you to do something, then respond concisely.",
		senderAgent, timeInfo, content, targetUser, senderAgent, senderAgent,
	)
	displayLabel := fmt.Sprintf("[%s]: %s", senderAgent, content)
	return prompt, displayLabel
}
