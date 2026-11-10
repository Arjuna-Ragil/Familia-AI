import { useState, useEffect } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';

export function useNetworkSettings({ isOpen, characterName = 'Familia', baseServerUrl = '' }) {
  const [networkStatus, setNetworkStatus] = useState({
    agentName: '',
    deviceName: '',
    tailscaleIp: '',
    serverUrl: '',
    serverOnline: false,
    wsConnected: false,
    agents: [],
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
      serverUrl: status.serverUrl || baseServerUrl || '',
      serverOnline: Boolean(status.serverOnline),
      wsConnected: Boolean(status.wsConnected),
      agents: Array.isArray(status.agents) ? status.agents : [],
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

  const reconfigureNetwork = async (newServerUrl) => {
    setNetworkStatus(prev => ({ ...prev, loading: true }));
    try {
      let status = null;
      if (window.go?.handlers?.NetworkHandler?.ReconfigureNetwork) {
        status = await window.go.handlers.NetworkHandler.ReconfigureNetwork(newServerUrl);
      } else if (window.go?.handlers?.NetworkHandler?.RefreshNetwork) {
        status = await window.go.handlers.NetworkHandler.RefreshNetwork();
      }
      applyStatus(status);
    } catch (err) {
      console.warn('[Settings] Failed to reconfigure network:', err);
      setNetworkStatus(prev => ({
        ...prev,
        loading: false,
        errorMessage: err?.message || String(err)
      }));
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadNetworkStatus(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleWsStatus = (connected) => {
      const isConn = Boolean(connected);
      setNetworkStatus(prev => {
        const selfName = (prev.agentName || characterName || 'familia').toLowerCase();
        const updatedAgents = Array.isArray(prev.agents)
          ? prev.agents.map(ag => {
              if (ag.name?.toLowerCase() === selfName && isConn) {
                return { ...ag, status: 'online' };
              }
              return ag;
            })
          : prev.agents;

        return {
          ...prev,
          wsConnected: isConn,
          agents: updatedAgents
        };
      });
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('network_ws_status', handleWsStatus);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('network_ws_status', handleWsStatus);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('network_ws_status');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('network_ws_status');
      }
    };
  }, []);

  return {
    networkStatus,
    setNetworkStatus,
    loadNetworkStatus,
    reconfigureNetwork
  };
}

