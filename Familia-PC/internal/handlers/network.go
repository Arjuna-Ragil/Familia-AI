package handlers

import (
	"Familia/internal/dto"
	"Familia/internal/services"
)

type NetworkHandler struct {
	NetworkService *services.NetworkService
}

func NewNetworkHandler(networkService *services.NetworkService) *NetworkHandler {
	return &NetworkHandler{
		NetworkService: networkService,
	}
}

func (h *NetworkHandler) GetAgents() ([]dto.AgentInfo, error) {
	return h.NetworkService.GetAgents()
}

func (h *NetworkHandler) SendMessage(receiver, content string) (string, error) {
	return h.NetworkService.SendMessage(receiver, content)
}

func (h *NetworkHandler) FlushPendingPrompts() {
	h.NetworkService.FlushPendingPrompts()
}

func (h *NetworkHandler) GetNetworkStatus() services.NetworkStatus {
	return h.NetworkService.GetNetworkStatus()
}

func (h *NetworkHandler) RefreshNetwork() services.NetworkStatus {
	return h.NetworkService.RefreshNetwork()
}

func (h *NetworkHandler) ReconfigureNetwork(newServerURL string) services.NetworkStatus {
	return h.NetworkService.ReconfigureNetwork(newServerURL)
}

