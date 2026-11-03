package network

type AgentRegistration struct {
	Name   string `json:"name" binding:"required"`
	Device string `json:"device" binding:"required"`
	IP     string `json:"ip" binding:"required"`
}

type AgentInfo struct {
	ID        int    `json:"id"`
	Name      string `json:"name"`
	Device    string `json:"device"`
	IP        string `json:"ip"`
	Status    string `json:"status"`
	CreatedAt string `json:"created_at"`
}

type Message struct {
	ID        int64  `json:"id,omitempty"`
	Sender    string `json:"sender" binding:"required"`
	Receiver  string `json:"receiver" binding:"required"`
	Content   string `json:"content" binding:"required"`
	Status    string `json:"status,omitempty"`
	CreatedAt string `json:"created_at,omitempty"`
}