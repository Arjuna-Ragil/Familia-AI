import { useState, useEffect } from 'react';
import { EventsOn, EventsOff } from '../../wailsjs/runtime/runtime';

export function useSettingsLogic({
  isOpen,
  voiceVolume,
  voicePitch,
  wakeWordSensitivity,
  wakeWord,
  wakeWordEnabled,
  onConfigSaved,
  onImportModel
}) {
  const [config, setConfig] = useState({
    baseServerUrl: 'http://localhost:8081',
    searchServerUrl: 'http://localhost:8082',
    llmServerUrl: 'http://localhost:8080/v1/chat/completions',
    llmModel: 'gemma-4-E4B',
    ttsSid: 0,
    persona: {
      characterName: 'Familia',
      userName: 'User',
      personality: 'Caring, smart, kinda shy, but still wants to open up. Slightly likes the user. Warm and conversational, not rigid.',
      appearance: 'Dark hair with pinkish color gradient flowing down, glasses with pink shaded lenses, and a pink bowtie in hair.',
      rolePurpose: 'Help and assist in day-to-day activities, studying, or general tasks.',
      additionalNotes: 'Always speak in English in the chat conversation, but for generated documents or files, write in whatever language requested.'
    },
    mcpServers: {}
  });

  const [customTools, setCustomTools] = useState([]);
  const [showAddMcp, setShowAddMcp] = useState(false);
  const [newMcp, setNewMcp] = useState({
    key: '',
    mentionTag: '',
    keywords: '',
    command: 'npx',
    args: ''
  });

  const [testStatus, setTestStatus] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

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

  const loadBackendConfig = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.GetConfig) {
        const backendCfg = await window.go.handlers.SettingsHandler.GetConfig();
        if (backendCfg) {
          setConfig(prev => ({
            ...prev,
            ...backendCfg,
            ttsSid: backendCfg.ttsSid !== undefined ? backendCfg.ttsSid : (prev.ttsSid || 0),
            persona: {
              ...prev.persona,
              ...(backendCfg.persona || {})
            },
            mcpServers: backendCfg.mcpServers || {}
          }));
        }
      }
    } catch (err) {
      console.warn('[Settings] Failed to fetch backend config, using defaults:', err);
    }
  };

  const loadCustomTools = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.GetCustomTools) {
        const list = await window.go.handlers.SettingsHandler.GetCustomTools();
        setCustomTools(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      console.warn('[Settings] Failed to load custom tools:', err);
    }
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

      if (status) {
        setNetworkStatus({
          agentName: status.agentName || config.persona?.characterName || 'Familia',
          deviceName: status.deviceName || '',
          tailscaleIp: status.tailscaleIp || '',
          serverUrl: status.serverUrl || config.baseServerUrl || '',
          serverOnline: Boolean(status.serverOnline),
          wsConnected: Boolean(status.wsConnected),
          agents: Array.isArray(status.agents) ? status.agents : [],
          errorMessage: status.errorMessage || '',
          loading: false
        });
      } else {
        setNetworkStatus(prev => ({ ...prev, loading: false }));
      }
    } catch (err) {
      console.warn('[Settings] Failed to load network status:', err);
      setNetworkStatus(prev => ({
        ...prev,
        loading: false,
        errorMessage: err?.message || String(err)
      }));
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadBackendConfig();
      loadCustomTools();
      loadNetworkStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleWsStatus = (connected) => {
      setNetworkStatus(prev => ({
        ...prev,
        wsConnected: Boolean(connected)
      }));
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

  const handleToggleScript = async (folderName, enabled) => {
    try {
      if (window.go?.handlers?.SettingsHandler?.ToggleCustomTool) {
        const updated = await window.go.handlers.SettingsHandler.ToggleCustomTool(folderName, enabled);
        if (Array.isArray(updated)) {
          setCustomTools(updated);
        }
      }
    } catch (err) {
      console.error('[Settings] Failed to toggle script tool:', err);
    }
  };

  const handleOpenScriptsFolder = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.OpenScriptsFolder) {
        await window.go.handlers.SettingsHandler.OpenScriptsFolder();
      }
    } catch (err) {
      console.error('[Settings] Failed to open scripts folder:', err);
    }
  };

  const handleAddMcpServer = () => {
    const cleanKey = newMcp.key.trim().toLowerCase().replace(/\s+/g, '_');
    if (!cleanKey || !newMcp.command.trim()) return;

    const tag = newMcp.mentionTag.trim()
      ? (newMcp.mentionTag.trim().startsWith('@') ? newMcp.mentionTag.trim() : '@' + newMcp.mentionTag.trim())
      : '@' + cleanKey;

    const kwList = newMcp.keywords
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const argsList = newMcp.args
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    setConfig(prev => ({
      ...prev,
      mcpServers: {
        ...(prev.mcpServers || {}),
        [cleanKey]: {
          name: cleanKey,
          mentionTag: tag,
          keywords: kwList,
          command: newMcp.command.trim(),
          args: argsList,
          enabled: true
        }
      }
    }));

    setNewMcp({ key: '', mentionTag: '', keywords: '', command: 'npx', args: '' });
    setShowAddMcp(false);
  };

  const handleToggleMcpServer = (key, enabled) => {
    setConfig(prev => ({
      ...prev,
      mcpServers: {
        ...(prev.mcpServers || {}),
        [key]: {
          ...prev.mcpServers[key],
          enabled
        }
      }
    }));
  };

  const handleDeleteMcpServer = (key) => {
    setConfig(prev => {
      const next = { ...(prev.mcpServers || {}) };
      delete next[key];
      return {
        ...prev,
        mcpServers: next
      };
    });
  };

  const handlePersonaChange = (field, value) => {
    setConfig(prev => ({
      ...prev,
      persona: {
        ...prev.persona,
        [field]: value
      }
    }));
  };

  const handleSystemChange = (field, value) => {
    setConfig(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleTestConnection = async (type, url) => {
    setTestStatus(prev => ({ ...prev, [type]: { loading: true } }));
    try {
      if (window.go?.handlers?.SettingsHandler?.TestConnection) {
        const [ok, msg] = await window.go.handlers.SettingsHandler.TestConnection(url);
        setTestStatus(prev => ({ ...prev, [type]: { loading: false, ok, msg } }));
      } else {
        setTestStatus(prev => ({ ...prev, [type]: { loading: false, ok: true, msg: 'Ready' } }));
      }
    } catch (e) {
      setTestStatus(prev => ({ ...prev, [type]: { loading: false, ok: false, msg: e.message || String(e) } }));
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(config);
      }
      localStorage.setItem('familia_voice_vol', voiceVolume);
      localStorage.setItem('familia_voice_pitch', voicePitch);
      localStorage.setItem('familia_wakeword_sens', wakeWordSensitivity);
      localStorage.setItem('familia_wakeword', wakeWord || '');
      localStorage.setItem('familia_wakeword_enabled', wakeWordEnabled ? 'true' : 'false');
      localStorage.setItem('familia_tts_sid', config.ttsSid !== undefined ? config.ttsSid : 0);

      if (onConfigSaved) {
        onConfigSaved(config);
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('[Settings] Failed to save config:', err);
      alert('Gagal menyimpan konfigurasi: ' + (err.message || err));
    } finally {
      setIsSaving(false);
    }
  };

  const triggerImport = async () => {
    if (isImporting) return;
    setIsImporting(true);
    try {
      if (onImportModel) {
        await onImportModel();
      }
    } finally {
      setIsImporting(false);
    }
  };

  return {
    config,
    setConfig,
    customTools,
    showAddMcp,
    setShowAddMcp,
    newMcp,
    setNewMcp,
    testStatus,
    isSaving,
    saveSuccess,
    isImporting,
    loadCustomTools,
    handleToggleScript,
    handleOpenScriptsFolder,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleDeleteMcpServer,
    handlePersonaChange,
    handleSystemChange,
    handleTestConnection,
    handleSave,
    triggerImport,
    networkStatus,
    loadNetworkStatus
  };
}

