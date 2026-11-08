import { useState, useEffect } from 'react';
import { useNetworkSettings } from './useNetworkSettings';
import { useMcpAndToolsSettings } from './useMcpAndToolsSettings';
import { useLlamaRunnerSettings } from './useLlamaRunnerSettings';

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

  const [testStatus, setTestStatus] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  // Sub-hook 1: Network & Mesh
  const { networkStatus, loadNetworkStatus } = useNetworkSettings({
    isOpen,
    characterName: config.persona?.characterName,
    baseServerUrl: config.baseServerUrl
  });

  // Sub-hook 2: MCP Servers & Dynamic Script Tools
  const {
    customTools,
    showAddMcp,
    setShowAddMcp,
    newMcp,
    setNewMcp,
    loadCustomTools,
    handleToggleScript,
    handleOpenScriptsFolder,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleDeleteMcpServer
  } = useMcpAndToolsSettings({ config, setConfig });

  // Sub-hook 3: Local LLM Runner (llama.cpp)
  const llamaRunner = useLlamaRunnerSettings({
    isOpen,
    onServerRunning: ({ serverUrl, model }) => {
      setConfig(prev => ({
        ...prev,
        llmServerUrl: serverUrl,
        llmModel: model || prev.llmModel
      }));
    },
    onModelChange: (model) => {
      setConfig(prev => ({ ...prev, llmModel: model }));
    }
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
          if (backendCfg.llamaPath) {
            llamaRunner.verifyAndLoadLlamaFolder(backendCfg.llamaPath);
          }
        }
      }
    } catch (err) {
      console.warn('[Settings] Failed to fetch backend config, using defaults:', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadBackendConfig();
      loadCustomTools();
    }
  }, [isOpen]);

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
      const configToSave = {
        ...config,
        llamaPath: llamaRunner.llamaConfig.llamaPath || config.llamaPath
      };
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(configToSave);
      }
      if (llamaRunner.llamaDetected && llamaRunner.llamaConfig.llamaPath) {
        await llamaRunner.handleSaveLlamaConfig();
      }
      localStorage.setItem('familia_voice_vol', voiceVolume);
      localStorage.setItem('familia_voice_pitch', voicePitch);
      localStorage.setItem('familia_wakeword_sens', wakeWordSensitivity);
      localStorage.setItem('familia_wakeword', wakeWord || '');
      localStorage.setItem('familia_wakeword_enabled', wakeWordEnabled ? 'true' : 'false');
      localStorage.setItem('familia_tts_sid', config.ttsSid !== undefined ? config.ttsSid : 0);

      if (onConfigSaved) {
        onConfigSaved(configToSave);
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
    loadNetworkStatus,
    ...llamaRunner
  };
}
