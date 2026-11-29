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

func (h *NetworkHandler) GenerateInvite() (dto.InviteResult, error) {
	return h.NetworkService.GenerateInvite()
}

func (h *NetworkHandler) PairWithInvite(code string) (services.NetworkStatus, error) {
	return h.NetworkService.PairWithInvite(code)
}

func (h *NetworkHandler) RemovePeer(peerID string) (services.NetworkStatus, error) {
	return h.NetworkService.RemovePeer(peerID)
}
