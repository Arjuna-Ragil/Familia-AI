package network

import (
	"io"
	"log"
	"sync"
	"time"

	"golang.org/x/net/websocket"
)

type NetServ struct {
	Repo    *NetRepo
	mu      sync.RWMutex
	clients map[string]*websocket.Conn
}

func NewNetServ(repo *NetRepo) *NetServ {
	return &NetServ{
		Repo:    repo,
		clients: make(map[string]*websocket.Conn),
	}
}

func (s *NetServ) AgentRegister(regis *AgentRegistration) error {
	return s.Repo.AgentInsert(regis.Name, regis.Device, regis.IP)
}

func (s *NetServ) GetAgents() ([]AgentInfo, error) {
	agents, err := s.Repo.GetAgents()
	if err != nil {
		return nil, err
	}

	// Status ditentukan secara dinamis murni dari koneksi WebSocket aktif
	s.mu.RLock()
	defer s.mu.RUnlock()

	for i := range agents {
		if _, online := s.clients[agents[i].Name]; online {
			agents[i].Status = "online"
		} else {
			agents[i].Status = "offline"
		}
	}

	return agents, nil
}

func (s *NetServ) HandleWS(agentName string, ws *websocket.Conn) {
	s.mu.Lock()
	if oldConn, exists := s.clients[agentName]; exists && oldConn != nil {
		_ = oldConn.Close()
	}
	s.clients[agentName] = ws
	s.mu.Unlock()

	log.Printf("[NetServ] Agent %s terhubung via WebSocket (online)", agentName)

	defer func() {
		s.mu.Lock()
		if currentConn, exists := s.clients[agentName]; exists && currentConn == ws {
			delete(s.clients, agentName)
			s.mu.Unlock()
			log.Printf("[NetServ] Agent %s terputus dari WebSocket (offline)", agentName)
		} else {
			s.mu.Unlock()
		}
		_ = ws.Close()
	}()

	// Jaga koneksi tetap terbuka dan deteksi saat client disconnect
	buf := make([]byte, 512)
	for {
		if _, err := ws.Read(buf); err != nil {
			if err != io.EOF {
				log.Printf("[NetServ] WebSocket read error untuk agent %s: %v", agentName, err)
			}
			break
		}
	}
}

func (s *NetServ) SendMessage(message *Message) error {
	msgID, err := s.Repo.AddInbox(message.Sender, message.Receiver, message.Content)
	if err != nil {
		return err
	}

	message.ID = msgID
	message.Status = "unread"
	message.CreatedAt = time.Now().Format(time.RFC3339)

	// Cek apakah agent penerima sedang terhubung via WebSocket
	s.mu.RLock()
	ws, online := s.clients[message.Receiver]
	s.mu.RUnlock()

	if online && ws != nil {
		_ = ws.SetWriteDeadline(time.Now().Add(3 * time.Second))
		if err := websocket.JSON.Send(ws, message); err != nil {
			log.Printf("[NetServ] Gagal kirim langsung ke agent %s, pesan tetap unread di inbox: %v", message.Receiver, err)
		} else {
			message.Status = "read"
			if err := s.Repo.MarkAsRead(msgID); err != nil {
				log.Printf("[NetServ] Gagal update status read untuk message ID %d: %v", msgID, err)
			}
		}
	}

	return nil
}

func (s *NetServ) ReadMessage(receiver string) ([]Message, error) {
	return s.Repo.ReadInbox(receiver)
}
