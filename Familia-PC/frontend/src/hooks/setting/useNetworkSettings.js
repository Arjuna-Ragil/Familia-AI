import { useState, useEffect } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';

export function useNetworkSettings({ isOpen, characterName = 'Familia' }) {
  const [networkStatus, setNetworkStatus] = useState({
    agentName: '',
    deviceName: '',
    tailscaleIp: '',
    p2pPort: 47777,
    listening: false,
    listeningAddr: '',
    peers: [],
    errorMessage: '',
    loading: false
  });

  const applyStatus = (status) => {
    if (!status) {
      setNetworkStatus(prev => ({ ...prev, loading: false }));
      return;
    }
    setNetworkStatus({
      agentName: status.agentName || characterName || 'Familia',
      deviceName: status.deviceName || '',
      tailscaleIp: status.tailscaleIp || '',
      p2pPort: status.p2pPort || 47777,
      listening: Boolean(status.listening),
      listeningAddr: status.listeningAddr || '',
      peers: Array.isArray(status.peers) ? status.peers : [],
      errorMessage: status.errorMessage || '',
      loading: false
    });
  };

  const loadNetworkStatus = async (isRefresh = false) => {
    setNetworkStatus(prev => ({ ...prev, loading: true }));
    try {
      let status = null;
      if (isRefresh && window.go?.handlers?.NetworkHandler?.RefreshNetwork) {
        status = await window.go.handlers.NetworkHandler.RefreshNetwork();
      } else if (window.go?.handlers?.NetworkHandler?.GetNetworkStatus) {
        status = await window.go.handlers.NetworkHandler.GetNetworkStatus();
      }
      applyStatus(status);
    } catch (err) {
      console.warn('[Settings] Failed to load network status:', err);
      setNetworkStatus(prev => ({
        ...prev,
        loading: false,
        errorMessage: err?.message || String(err)
      }));
    }
  };

  const generateInvite = async () => {
    if (!window.go?.handlers?.NetworkHandler?.GenerateInvite) {
      throw new Error('NetworkHandler.GenerateInvite is unavailable');
    }
    return window.go.handlers.NetworkHandler.GenerateInvite();
  };

  const pairWithInvite = async (code) => {
    setNetworkStatus(prev => ({ ...prev, loading: true, errorMessage: '' }));
    try {
      const status = await window.go.handlers.NetworkHandler.PairWithInvite(code);
      applyStatus(status);
      return status;
    } catch (err) {
      setNetworkStatus(prev => ({
        ...prev,
        loading: false,
        errorMessage: err?.message || String(err)
      }));
      throw err;
    }
  };

  const removePeer = async (peerId) => {
    setNetworkStatus(prev => ({ ...prev, loading: true, errorMessage: '' }));
    try {
      const status = await window.go.handlers.NetworkHandler.RemovePeer(peerId);
      applyStatus(status);
      return status;
    } catch (err) {
      setNetworkStatus(prev => ({
        ...prev,
        loading: false,
        errorMessage: err?.message || String(err)
      }));
      throw err;
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadNetworkStatus(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handlePeersUpdated = () => {
      loadNetworkStatus(false);
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('network_peers_updated', handlePeersUpdated);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('network_peers_updated', handlePeersUpdated);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('network_peers_updated');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('network_peers_updated');
      }
    };
  }, []);

  return {
    networkStatus,
    setNetworkStatus,
    loadNetworkStatus,
    generateInvite,
    pairWithInvite,
    removePeer
  };
}
