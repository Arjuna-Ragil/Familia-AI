package familianetwork

import (
	"Familia/internal"
	"Familia/internal/dto"
	"Familia/internal/helpers"
	"encoding/json"
	"fmt"
	"strings"
)

type CheckAgentStatusArgs struct {
	AgentName string `json:"agent_name,omitempty"` // Optional: check a specific paired agent name, or omit to check all paired peers
}

func init() {
	helpers.RegisterTool("check_agent_status", runCheckAgentStatus)
}

func runCheckAgentStatus(argumentsJSON string) string {
	return checkAgentStatusWithFile(internal.ResolveAppDataFile(helpers.PeersFileName), argumentsJSON)
}

func checkAgentStatusWithFile(peersFile, argumentsJSON string) string {
	var args CheckAgentStatusArgs
	if strings.TrimSpace(argumentsJSON) != "" {
		if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
			return "Error parsing check_agent_status arguments: " + err.Error()
		}
	}

	peers, err := helpers.LoadPairedPeersFromFile(peersFile)
	if err != nil {
		return "Error loading paired peers: " + err.Error()
	}
	if len(peers) == 0 {
		return "No paired peer agents configured yet. Ask the user to pair devices in Settings > Familia Network."
	}

	target := strings.TrimSpace(args.AgentName)
	var filtered []dto.PeerConfig
	if target != "" {
		for _, p := range peers {
			if strings.EqualFold(p.AgentName, target) || p.ID == target {
				filtered = append(filtered, p)
			}
		}
		if len(filtered) == 0 {
			names := make([]string, 0, len(peers))
			for _, p := range peers {
				names = append(names, p.AgentName)
			}
			return fmt.Sprintf("Agent '%s' is not in paired peers. Paired agents: %s.", target, strings.Join(names, ", "))
		}
	} else {
		filtered = peers
	}

	statuses := helpers.CheckAllPeersStatus(nil, filtered)
	var sb strings.Builder
	sb.WriteString("Paired Familia P2P Agents Status:\n")
	for i, st := range statuses {
		device := st.DeviceName
		if device == "" {
			device = "unknown device"
		}
		if st.Status == "online" {
			fmt.Fprintf(&sb, "%d. %s @ %s (%s:%d) -> ONLINE (%dms)\n", i+1, st.AgentName, device, st.TailscaleIP, st.Port, st.LatencyMs)
		} else {
			errNote := ""
			if st.Error != "" {
				errNote = " - " + st.Error
			}
			fmt.Fprintf(&sb, "%d. %s @ %s (%s:%d) -> OFFLINE%s\n", i+1, st.AgentName, device, st.TailscaleIP, st.Port, errNote)
		}
	}
	return strings.TrimSpace(sb.String())
}
