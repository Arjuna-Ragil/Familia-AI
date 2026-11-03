package network

import (
	"database/sql"
	"log"
)

type NetRepo struct {
	DB *sql.DB
}

func NewNetRepo(db *sql.DB) *NetRepo {
	return &NetRepo{DB: db}
}

func (r *NetRepo) AgentInsert(name, device, ip string) error {
	_, err := r.DB.Exec(`
		INSERT INTO agent (name, device, ip) VALUES (?, ?, ?)
		ON CONFLICT(name) DO UPDATE SET
			device = excluded.device,
			ip = excluded.ip
	`, name, device, ip)
	return err
}

func (r *NetRepo) GetAgents() ([]AgentInfo, error) {
	rows, err := r.DB.Query(`
		SELECT id, name, device, ip, created_at FROM agent
	`)
	if err != nil {
		return nil, err
	}
	defer func() {
		if err := rows.Close(); err != nil {
			log.Print("failed to close query rows: ", err.Error())
		}
	}()

	var agents []AgentInfo
	for rows.Next() {
		var a AgentInfo
		if err := rows.Scan(&a.ID, &a.Name, &a.Device, &a.IP, &a.CreatedAt); err != nil {
			return nil, err
		}
		agents = append(agents, a)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return agents, nil
}

func (r *NetRepo) AddInbox(sender, receiver, content string) (int64, error) {
	res, err := r.DB.Exec(`
		INSERT INTO inbox (sender, receiver, content, status) VALUES (?, ?, ?, 'unread')
	`, sender, receiver, content)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func (r *NetRepo) MarkAsRead(id int64) error {
	_, err := r.DB.Exec(`
		UPDATE inbox SET status = 'read', read_at = CURRENT_TIMESTAMP WHERE id = ?
	`, id)
	return err
}

func (r *NetRepo) ReadInbox(receiver string) ([]Message, error) {
	rows, err := r.DB.Query(`
		SELECT id, sender, receiver, content, status, created_at FROM inbox
		WHERE receiver = ? AND status = 'unread'
		ORDER BY created_at ASC
	`, receiver)
	if err != nil {
		return nil, err
	}
	defer func() {
		if err := rows.Close(); err != nil {
			log.Print("failed to close query rows: ", err.Error())
		}
	}()

	var messages []Message
	for rows.Next() {
		var msg Message
		if err := rows.Scan(&msg.ID, &msg.Sender, &msg.Receiver, &msg.Content, &msg.Status, &msg.CreatedAt); err != nil {
			return nil, err
		}
		messages = append(messages, msg)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if len(messages) > 0 {
		_, err = r.DB.Exec(`
			UPDATE inbox SET status = 'read', read_at = CURRENT_TIMESTAMP
			WHERE receiver = ? AND status = 'unread'
		`, receiver)
		if err != nil {
			log.Print("failed to mark inbox messages as read: ", err.Error())
		}
	}

	return messages, nil
}
