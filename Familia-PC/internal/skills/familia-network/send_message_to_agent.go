package familianetwork

import (
	"Familia/internal"
	"Familia/internal/helpers"
	"encoding/json"
)

type SendMessageToAgentArgs struct {
	Receiver string `json:"receiver"` // Target peer agent name on the network
	Content  string `json:"content"`  // Message text to deliver to the target agent
}

func init() {
	helpers.RegisterTool("send_message_to_agent", runSendMessageToAgent)
}

func runSendMessageToAgent(argumentsJSON string) string {
	var args SendMessageToAgentArgs
	if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
		return "Error parsing send_message_to_agent arguments: " + err.Error()
	}

	cfg := internal.GetConfig()
	serverURL := helpers.NormalizeURL(cfg.BaseServerURL, "http://localhost:8081")
	senderName := cfg.GetAgentName()

	resMsg, err := helpers.SendMessageToAgent(serverURL, senderName, args.Receiver, args.Content)
	if err != nil {
		return "Error sending message to agent: " + err.Error()
	}
	return resMsg
}
