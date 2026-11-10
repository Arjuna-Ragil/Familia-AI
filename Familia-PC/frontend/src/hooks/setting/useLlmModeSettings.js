export function useLlmModeSettings({ config, setConfig, llamaRunner }) {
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

  return {
    handleSelectCloudModel,
    handleAddCloudModel,
    handleDeleteCloudModel,
    handleLlmProviderModeChange,
    handleSelectActiveLlamaModel
  };
}

