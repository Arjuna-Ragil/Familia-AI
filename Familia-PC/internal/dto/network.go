package dto

type AgentRegisterRequest struct {
	Name   string `json:"name"`
	Device string `json:"device"`
	IP     string `json:"ip"`
}

type AgentInfo struct {
	ID        int    `json:"id"`
	Name      string `json:"name"`
	Device    string `json:"device"`
	IP        string `json:"ip"`
	Status    string `json:"status"`
	CreatedAt string `json:"created_at"`
}

type AgentsResponse struct {
	Agents []AgentInfo `json:"agents"`
}

type NetworkMessage struct {
	ID        int64  `json:"id,omitempty"`
	Sender    string `json:"sender"`
	Receiver  string `json:"receiver"`
	Content   string `json:"content"`
	Status    string `json:"status,omitempty"`
	CreatedAt string `json:"created_at,omitempty"`
}

type SendMessageRequest struct {
	Sender   string `json:"sender"`
	Receiver string `json:"receiver"`
	Content  string `json:"content"`
}

type SendMessageResponse struct {
	Message string         `json:"message"`
	Data    NetworkMessage `json:"data"`
}

type InboxResponse struct {
	Messages []NetworkMessage `json:"messages"`
}

