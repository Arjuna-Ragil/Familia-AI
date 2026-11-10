import { useState, useEffect, useRef } from 'react';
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
  const [config, setConfig] = useState(() => {
    const savedMode = localStorage.getItem('familia_llm_mode') || 'local';
    return {
      baseServerUrl: 'http://localhost:8081',
      searchServerUrl: 'http://localhost:8082',
      llmServerUrl: 'http://localhost:8080/v1/chat/completions',
      llmModel: 'gemma-4-E4B',
      llmApiKey: '',
      llmProviderMode: savedMode,
      cloudModels: [],
      activeCloudModelId: '',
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
    };
  });

  const [testStatus, setTestStatus] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const { networkStatus, loadNetworkStatus } = useNetworkSettings({
    isOpen,
    characterName: config.persona?.characterName,
    baseServerUrl: config.baseServerUrl
  });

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

  const llamaRunner = useLlamaRunnerSettings({
    isOpen,
    onServerRunning: ({ serverUrl, model }) => {
      setConfig(prev => {
        if (prev.llmProviderMode === 'cloud') return prev;
        return {
          ...prev,
          llmServerUrl: serverUrl,
          llmModel: model || prev.llmModel
        };
      });
    },
    onModelChange: (model) => {
      setConfig(prev => {
        if (prev.llmProviderMode === 'cloud') return prev;
        return { ...prev, llmModel: model };
      });
    }
  });

  const loadBackendConfig = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.GetConfig) {
        const backendCfg = await window.go.handlers.SettingsHandler.GetConfig();
        let cloudList = [];
        try {
          if (window.go?.handlers?.SettingsHandler?.GetCloudModels) {
            const loadedCloud = await window.go.handlers.SettingsHandler.GetCloudModels();
            if (Array.isArray(loadedCloud) && loadedCloud.length > 0) {
              cloudList = loadedCloud;
            }
          }
        } catch (e) {
          console.warn('[Settings] GetCloudModels notice:', e);
        }
        if (cloudList.length === 0 && Array.isArray(backendCfg?.cloudModels)) {
          cloudList = backendCfg.cloudModels;
        }

        if (backendCfg) {
          setConfig(prev => {
            const list = cloudList.length > 0 ? cloudList : (prev.cloudModels || []);
            const currentMode = backendCfg.llmProviderMode || 'local';
            localStorage.setItem('familia_llm_mode', currentMode);

            let activeCloudId = '';
            if (currentMode === 'cloud') {
              activeCloudId = backendCfg.activeCloudModelId || localStorage.getItem('familia_active_cloud_id') || '';
              if (!activeCloudId && list.length > 0) {
                activeCloudId = list[0].id || list[0].model;
              }
            }

            return {
              ...prev,
              ...backendCfg,
              cloudModels: list,
              llmApiKey: backendCfg.llmApiKey || '',
              llmProviderMode: currentMode,
              activeCloudModelId: activeCloudId,
              ttsSid: backendCfg.ttsSid !== undefined ? backendCfg.ttsSid : (prev.ttsSid || 0),
              persona: {
                ...prev.persona,
                ...(backendCfg.persona || {})
              },
              mcpServers: backendCfg.mcpServers || {}
            };
          });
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

  // Debounced auto-save for voice sliders and ttsSid
  const prevTtsSidRef = useRef(config.ttsSid);
  const voiceDebounceRef = useRef(null);
  const isInitialVoiceMountRef = useRef(true);

  useEffect(() => {
    if (isInitialVoiceMountRef.current) {
      isInitialVoiceMountRef.current = false;
      prevTtsSidRef.current = config.ttsSid;
      return;
    }

    if (voiceDebounceRef.current) {
      clearTimeout(voiceDebounceRef.current);
    }

    voiceDebounceRef.current = setTimeout(async () => {
      try {
        localStorage.setItem('familia_voice_vol', String(voiceVolume));
        localStorage.setItem('familia_voice_pitch', String(voicePitch));
        localStorage.setItem('familia_wakeword_sens', String(wakeWordSensitivity));
        localStorage.setItem('familia_wakeword', wakeWord || '');
        localStorage.setItem('familia_wakeword_enabled', wakeWordEnabled ? 'true' : 'false');

        if (config.ttsSid !== undefined) {
          localStorage.setItem('familia_tts_sid', String(config.ttsSid));
          if (config.ttsSid !== prevTtsSidRef.current) {
            prevTtsSidRef.current = config.ttsSid;
            if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
              await window.go.handlers.SettingsHandler.SaveConfig(config);
            }
          }
        }
      } catch (err) {
        console.warn('[Settings] Failed debounced voice auto-save:', err);
      }
    }, 400);

    return () => {
      if (voiceDebounceRef.current) {
        clearTimeout(voiceDebounceRef.current);
      }
    };
  }, [voiceVolume, voicePitch, wakeWordSensitivity, wakeWord, wakeWordEnabled, config.ttsSid]);

  const handleSavePersona = async (newPersona) => {
    try {
      const updatedConfig = {
        ...config,
        persona: newPersona
      };
      setConfig(updatedConfig);

      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(updatedConfig);
      }

      if (newPersona?.characterName) {
        localStorage.setItem('familia_char_name', newPersona.characterName);
      }
      if (newPersona?.userName) {
        localStorage.setItem('familia_user_name', newPersona.userName);
      }

      if (onConfigSaved) {
        onConfigSaved(updatedConfig);
      }
      return true;
    } catch (err) {
      console.error('[Settings] Failed to save persona:', err);
      throw err;
    }
  };

  const handleSaveEndpoints = async (newEndpoints) => {
    try {
      const updatedConfig = {
        ...config,
        baseServerUrl: newEndpoints.baseServerUrl,
        llmServerUrl: newEndpoints.llmServerUrl,
        llmModel: newEndpoints.llmModel,
        searchServerUrl: newEndpoints.searchServerUrl
      };
      setConfig(updatedConfig);

      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(updatedConfig);
      }

      if (onConfigSaved) {
        onConfigSaved(updatedConfig);
      }
      return true;
    } catch (err) {
      console.error('[Settings] Failed to save endpoints:', err);
      throw err;
    }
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
      const localPort = llamaRunner.llamaConfig.port || 8080;
      const currentServerUrl = config.llmServerUrl || `http://localhost:${localPort}/v1/chat/completions`;
      const currentModel = llamaRunner.llamaConfig.activeModel || config.llmModel || 'gemma-4-E4B';

      const configToSave = {
        ...config,
        llmServerUrl: currentServerUrl,
        llmModel: currentModel,
        llmProviderMode: config.llmProviderMode,
        activeCloudModelId: config.activeCloudModelId,
        llamaPath: llamaRunner.llamaConfig.llamaPath || config.llamaPath
      };

      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(configToSave);
      }
      if (window.go?.handlers?.SettingsHandler?.SaveCloudModels && Array.isArray(config.cloudModels)) {
        await window.go.handlers.SettingsHandler.SaveCloudModels(config.cloudModels);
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
      localStorage.setItem('familia_llm_mode', config.llmProviderMode || 'local');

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

  const handleSelectCloudModel = async (cloudModel) => {
    if (!cloudModel) return;
    localStorage.setItem('familia_llm_mode', 'cloud');
    localStorage.setItem('familia_active_cloud_id', cloudModel.id);

    const updated = {
      ...config,
      llmProviderMode: 'cloud',
      activeCloudModelId: cloudModel.id
    };

    setConfig(updated);

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(updated);
      }
    } catch (e) {
      console.warn('[Settings] Auto-save select cloud error:', e);
    }
  };

  const handleAddCloudModel = async (newModel) => {
    if (!newModel) return;
    const currentList = Array.isArray(config.cloudModels) ? config.cloudModels : [];
    const updatedList = [...currentList, newModel];
    
    localStorage.setItem('familia_llm_mode', 'cloud');
    localStorage.setItem('familia_active_cloud_id', newModel.id);

    const updated = {
      ...config,
      cloudModels: updatedList,
      llmProviderMode: 'cloud',
      activeCloudModelId: newModel.id
    };

    setConfig(updated);

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveCloudModels) {
        await window.go.handlers.SettingsHandler.SaveCloudModels(updatedList);
      }
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(updated);
      }
    } catch (e) {
      console.warn('[Settings] Auto-save add cloud error:', e);
    }
  };

  const handleDeleteCloudModel = async (modelId) => {
    const currentList = Array.isArray(config.cloudModels) ? config.cloudModels : [];
    const updatedList = currentList.filter(m => m.id !== modelId && m.model !== modelId);
    let nextActiveId = config.activeCloudModelId;

    if (config.activeCloudModelId === modelId || !updatedList.some(m => m.id === nextActiveId)) {
      nextActiveId = updatedList.length > 0 ? updatedList[0].id : '';
    }

    const updated = {
      ...config,
      cloudModels: updatedList,
      activeCloudModelId: nextActiveId
    };

    setConfig(updated);

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveCloudModels) {
        await window.go.handlers.SettingsHandler.SaveCloudModels(updatedList);
      }
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(updated);
      }
    } catch (e) {
      console.warn('[Settings] Auto-save delete cloud error:', e);
    }
  };

  const handleLlmProviderModeChange = async (mode) => {
    localStorage.setItem('familia_llm_mode', mode);

    let activeCloudId = '';
    if (mode === 'cloud') {
      activeCloudId = config.activeCloudModelId || (Array.isArray(config.cloudModels) && config.cloudModels[0]?.id) || '';
    }

    const updated = {
      ...config,
      llmProviderMode: mode,
      activeCloudModelId: activeCloudId
    };

    setConfig(updated);

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(updated);
      }
    } catch (e) {
      console.warn('[Settings] Auto-save mode change error:', e);
    }
  };

  const handleSelectActiveLlamaModel = async (alias) => {
    localStorage.setItem('familia_llm_mode', 'local');
    llamaRunner.handleSelectActiveLlamaModel(alias);

    const localPort = llamaRunner.llamaConfig.port || 8080;
    const updated = {
      ...config,
      llmProviderMode: 'local',
      llmModel: alias,
      llmServerUrl: `http://localhost:${localPort}/v1/chat/completions`,
      activeCloudModelId: ''
    };

    setConfig(updated);

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(updated);
      }
    } catch (e) {
      console.warn('[Settings] Auto-save select llama model error:', e);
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
    handleSavePersona,
    handleSystemChange,
    handleSaveEndpoints,
    handleTestConnection,
    handleSave,
    triggerImport,
    networkStatus,
    loadNetworkStatus,
    ...llamaRunner,
    handleSelectActiveLlamaModel,
    handleSelectCloudModel,
    handleAddCloudModel,
    handleDeleteCloudModel,
    handleLlmProviderModeChange
  };
}
