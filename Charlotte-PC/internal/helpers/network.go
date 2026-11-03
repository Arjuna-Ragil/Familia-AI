package helpers

import (
	"Charlotte/internal/dto"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	AgentName         = "charlotte"
	AgentDevice       = "desktop-windows"
	MaxInboxBatchSize = 3
)

func GetTailscaleIP() (string, error) {
	interfaces, err := net.Interfaces()
	if err != nil {
		return "", fmt.Errorf("gagal membaca network interface: %w", err)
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

	return "", fmt.Errorf("IP Tailscale tidak ditemukan (pastikan Tailscale sudah aktif)")
}

func RegisterAgent(serverURL, agentName, deviceName string) (string, error) {
	tailscaleIP, err := GetTailscaleIP()
	if err != nil {
		return "", err
	}

	payload := dto.AgentRegisterRequest{
		Name:   agentName,
		Device: deviceName,
		IP:     tailscaleIP,
	}

	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	client := &http.Client{Timeout: 10 * time.Second}
	endpoint := strings.TrimRight(serverURL, "/") + "/api/net/register"
	resp, err := client.Post(endpoint, "application/json", bytes.NewBuffer(bodyBytes))
	if err != nil {
		return tailscaleIP, fmt.Errorf("gagal menghubungi server registrasi: %w", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode != http.StatusOK {
		respBody, _ := io.ReadAll(resp.Body)
		return tailscaleIP, fmt.Errorf("registrasi gagal (status %d): %s", resp.StatusCode, string(respBody))
	}

	return tailscaleIP, nil
}

func GetRegisteredAgents(serverURL string) ([]dto.AgentInfo, error) {
	client := &http.Client{Timeout: 10 * time.Second}
	endpoint := strings.TrimRight(serverURL, "/") + "/api/net/agents"
	resp, err := client.Get(endpoint)
	if err != nil {
		return nil, fmt.Errorf("gagal mengambil daftar agen: %w", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode != http.StatusOK {
		respBody, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("server mengembalikan error (status %d): %s", resp.StatusCode, string(respBody))
	}

	var data dto.AgentsResponse
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return nil, fmt.Errorf("gagal membaca response daftar agen: %w", err)
	}

	return data.Agents, nil
}

func SendMessageToAgent(serverURL, sender, receiver, content string) (string, error) {
	receiverClean := strings.TrimSpace(strings.ToLower(receiver))
	contentClean := strings.TrimSpace(content)

	if receiverClean == "" {
		return "", fmt.Errorf("nama agen penerima (receiver) tidak boleh kosong")
	}
	if contentClean == "" {
		return "", fmt.Errorf("isi pesan (content) tidak boleh kosong")
	}
	if strings.EqualFold(receiverClean, sender) {
		return "", fmt.Errorf("tidak dapat mengirim pesan jaringan ke diri sendiri (%s)", sender)
	}

	agents, err := GetRegisteredAgents(serverURL)
	if err != nil {
		return "", fmt.Errorf("gagal memeriksa daftar agen di server: %w", err)
	}

	var matchedAgent *dto.AgentInfo
	var availableNames []string

	for i := range agents {
		ag := agents[i]
		if !strings.EqualFold(ag.Name, sender) {
			availableNames = append(availableNames, fmt.Sprintf("%s (%s)", ag.Name, ag.Status))
		}
		if strings.EqualFold(ag.Name, receiverClean) {
			matchedAgent = &ag
		}
	}

	if matchedAgent == nil {
		if len(availableNames) == 0 {
			return fmt.Sprintf("Gagal mengirim pesan: Agen '%s' tidak terdaftar, dan belum ada agen lain yang terdaftar di jaringan Familia saat ini.", receiver), nil
		}
		return fmt.Sprintf("Gagal mengirim pesan: Agen '%s' tidak ditemukan di jaringan Familia. Agen yang terdaftar saat ini: %s.", receiver, strings.Join(availableNames, ", ")), nil
	}

	reqPayload := dto.SendMessageRequest{
		Sender:   sender,
		Receiver: matchedAgent.Name,
		Content:  contentClean,
	}
	reqBytes, err := json.Marshal(reqPayload)
	if err != nil {
		return "", fmt.Errorf("gagal membuat payload pesan: %w", err)
	}

	client := &http.Client{Timeout: 10 * time.Second}
	endpoint := strings.TrimRight(serverURL, "/") + "/api/net/messages"
	resp, err := client.Post(endpoint, "application/json", bytes.NewBuffer(reqBytes))
	if err != nil {
		return "", fmt.Errorf("gagal mengirim pesan ke server: %w", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("server menolak pengiriman pesan (status %d): %s", resp.StatusCode, string(bodyBytes))
	}

	var sendResp dto.SendMessageResponse
	_ = json.Unmarshal(bodyBytes, &sendResp)

	if matchedAgent.Status == "online" || sendResp.Data.Status == "read" {
		return fmt.Sprintf("Message successfully sent and delivered in real-time to agent '%s' (status: online).", matchedAgent.Name), nil
	}

	return fmt.Sprintf("Message successfully sent to '%s's inbox. Note: '%s' is currently offline, so the message is queued and will be read when '%s' comes online.", matchedAgent.Name, matchedAgent.Name, matchedAgent.Name), nil
}

func FetchInboxMessages(serverURL, receiver string) ([]dto.NetworkMessage, error) {
	client := &http.Client{Timeout: 10 * time.Second}
	endpoint := fmt.Sprintf("%s/api/net/messages?receiver=%s", strings.TrimRight(serverURL, "/"), url.QueryEscape(receiver))

	resp, err := client.Get(endpoint)
	if err != nil {
		return nil, fmt.Errorf("gagal mengambil pesan inbox: %w", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode != http.StatusOK {
		respBody, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("server mengembalikan error saat fetch inbox (status %d): %s", resp.StatusCode, string(respBody))
	}

	var inboxResp dto.InboxResponse
	if err := json.NewDecoder(resp.Body).Decode(&inboxResp); err != nil {
		return nil, fmt.Errorf("gagal membaca response inbox: %w", err)
	}

	return inboxResp.Messages, nil
}

func ChunkNetworkMessages(messages []dto.NetworkMessage, maxBatchSize int) [][]dto.NetworkMessage {
	if maxBatchSize <= 0 {
		maxBatchSize = MaxInboxBatchSize
	}
	if len(messages) == 0 {
		return nil
	}

	var chunks [][]dto.NetworkMessage
	for i := 0; i < len(messages); i += maxBatchSize {
		end := i + maxBatchSize
		if end > len(messages) {
			end = len(messages)
		}
		chunks = append(chunks, messages[i:end])
	}
	return chunks
}

func FormatChunkPrompt(chunk []dto.NetworkMessage, batchIndex, totalBatches int) (string, string) {
	if len(chunk) == 0 {
		return "", ""
	}

	if len(chunk) == 1 && totalBatches <= 1 {
		msg := chunk[0]
		timeInfo := ""
		if msg.CreatedAt != "" {
			timeInfo = fmt.Sprintf(" (%s)", msg.CreatedAt)
		}
		prompt := fmt.Sprintf(
			"[Incoming Network Message from sister agent '%s'%s]:\n\"%s\"\n\nPlease inform Juna about this message from %s, or execute the task if %s asked you to do something, then respond concisely.",
			msg.Sender, timeInfo, msg.Content, msg.Sender, msg.Sender,
		)
		displayLabel := fmt.Sprintf("📩 [%s]: %s", msg.Sender, msg.Content)
		return prompt, displayLabel
	}

	var sb strings.Builder
	var displaySb strings.Builder

	fmt.Fprintf(&sb, "[Pending Inbox Messages - Batch %d of %d (%d messages received while you were offline)]:\n", batchIndex, totalBatches, len(chunk))
	fmt.Fprintf(&displaySb, "📬 Inbox (Batch %d/%d):\n", batchIndex, totalBatches)

	for i, msg := range chunk {
		timeInfo := ""
		if msg.CreatedAt != "" {
			timeInfo = fmt.Sprintf(" [%s]", msg.CreatedAt)
		}
		fmt.Fprintf(&sb, "%d. From '%s'%s: \"%s\"\n", i+1, msg.Sender, timeInfo, msg.Content)
		fmt.Fprintf(&displaySb, "%d. [%s]: %s\n", i+1, msg.Sender, msg.Content)
	}

	sb.WriteString("\nPlease summarize and address these messages for Juna clearly and concisely (or execute any requested tool actions).")
	return sb.String(), strings.TrimSpace(displaySb.String())
}

