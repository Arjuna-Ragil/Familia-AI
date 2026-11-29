package dto

type PeerConfig struct {
	ID            string `json:"id"`
	AgentName     string `json:"agentName"`
	DeviceName    string `json:"deviceName"`
	TailscaleIP   string `json:"tailscaleIp"`
	Port          int    `json:"port"`
	InboundToken  string `json:"inboundToken"`
	OutboundToken string `json:"outboundToken"`
	PairedAt      string `json:"pairedAt,omitempty"`
}

type PeerStatus struct {
	ID          string `json:"id"`
	AgentName   string `json:"agentName"`
	DeviceName  string `json:"deviceName"`
	TailscaleIP string `json:"tailscaleIp"`
	Port        int    `json:"port"`
	Status      string `json:"status"`
	LatencyMs   int64  `json:"latencyMs,omitempty"`
	Error       string `json:"error,omitempty"`
}

type InvitePayload struct {
	Version     int    `json:"v"`
	TailscaleIP string `json:"ip"`
	Port        int    `json:"port"`
	AgentName   string `json:"agentName"`
	DeviceName  string `json:"deviceName"`
	Secret      string `json:"secret"`
	ExpiresAt   int64  `json:"expiresAt"`
}

type InviteResult struct {
	Code      string `json:"code"`
	ExpiresAt string `json:"expiresAt"`
}

type P2PPairRequest struct {
	Secret       string `json:"secret"`
	AgentName    string `json:"agentName"`
	DeviceName   string `json:"deviceName"`
	TailscaleIP  string `json:"tailscaleIp"`
	Port         int    `json:"port"`
	TokenForSelf string `json:"tokenForSelf"`
}

type P2PPairResponse struct {
	OK           bool   `json:"ok"`
	AgentName    string `json:"agentName"`
	DeviceName   string `json:"deviceName"`
	TailscaleIP  string `json:"tailscaleIp"`
	Port         int    `json:"port"`
	TokenForPeer string `json:"tokenForPeer"`
	Message      string `json:"message,omitempty"`
}

type P2PPingResponse struct {
	OK         bool   `json:"ok"`
	AgentName  string `json:"agentName"`
	DeviceName string `json:"deviceName"`
	Timestamp  string `json:"timestamp"`
}

type P2PMessageRequest struct {
	Content string `json:"content"`
}

type P2PMessageResponse struct {
	OK          bool   `json:"ok"`
	DeliveredTo string `json:"deliveredTo"`
	Message     string `json:"message,omitempty"`
}
