export function useLlmModeSettings({ config, setConfig, llamaRunner, saveConfigPatch }) {
  const persistLlmPatch = async (patch, logLabel) => {
    if (saveConfigPatch) {
      try {
        await saveConfigPatch(patch, logLabel);
      } catch (e) {
        console.warn(`[Settings] ${logLabel} error:`, e);
      }
      return;
    }

    let snapshot;
    setConfig(prev => {
      snapshot = { ...prev, ...patch };
      return snapshot;
    });
    try {
      if (window.go?.handlers?.SettingsHandler?.SaveConfig && snapshot) {
        await window.go.handlers.SettingsHandler.SaveConfig(snapshot);
      }
    } catch (e) {
      console.warn(`[Settings] ${logLabel} error:`, e);
    }
  };

  const handleSelectCloudModel = async (cloudModel) => {
    if (!cloudModel) return;
    localStorage.setItem('familia_llm_mode', 'cloud');
    localStorage.setItem('familia_active_cloud_id', cloudModel.id);

    await persistLlmPatch(
      {
        llmProviderMode: 'cloud',
        activeCloudModelId: cloudModel.id
      },
      'Auto-save select cloud'
    );
  };

  const handleAddCloudModel = async (newModel) => {
    if (!newModel) return;
    const currentList = Array.isArray(config.cloudModels) ? config.cloudModels : [];
    const updatedList = [...currentList, newModel];

    localStorage.setItem('familia_llm_mode', 'cloud');
    localStorage.setItem('familia_active_cloud_id', newModel.id);

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveCloudModels) {
        await window.go.handlers.SettingsHandler.SaveCloudModels(updatedList);
      }
    } catch (e) {
      console.warn('[Settings] Auto-save add cloud error:', e);
    }

    await persistLlmPatch(
      {
        cloudModels: updatedList,
        llmProviderMode: 'cloud',
        activeCloudModelId: newModel.id
      },
      'Auto-save add cloud'
    );
  };

  const handleDeleteCloudModel = async (modelId) => {
    const currentList = Array.isArray(config.cloudModels) ? config.cloudModels : [];
    const updatedList = currentList.filter(m => m.id !== modelId && m.model !== modelId);
    let nextActiveId = config.activeCloudModelId;

    if (config.activeCloudModelId === modelId || !updatedList.some(m => m.id === nextActiveId)) {
      nextActiveId = updatedList.length > 0 ? updatedList[0].id : '';
    }

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveCloudModels) {
        await window.go.handlers.SettingsHandler.SaveCloudModels(updatedList);
      }
    } catch (e) {
      console.warn('[Settings] Auto-save delete cloud error:', e);
    }

    await persistLlmPatch(
      {
        cloudModels: updatedList,
        activeCloudModelId: nextActiveId
      },
      'Auto-save delete cloud'
    );
  };

  const handleLlmProviderModeChange = async (mode) => {
    localStorage.setItem('familia_llm_mode', mode);

    let activeCloudId = '';
    if (mode === 'cloud') {
      activeCloudId = config.activeCloudModelId || (Array.isArray(config.cloudModels) && config.cloudModels[0]?.id) || '';
    }

    await persistLlmPatch(
      {
        llmProviderMode: mode,
        activeCloudModelId: activeCloudId
      },
      'Auto-save mode change'
    );
  };

  const handleSelectActiveLlamaModel = async (alias) => {
    localStorage.setItem('familia_llm_mode', 'local');
    llamaRunner.handleSelectActiveLlamaModel(alias);

    const localPort = llamaRunner.llamaConfig.port || 8080;
    await persistLlmPatch(
      {
        llmProviderMode: 'local',
        llmModel: alias,
        llmServerUrl: `http://localhost:${localPort}/v1/chat/completions`,
        activeCloudModelId: ''
      },
      'Auto-save select llama model'
    );
  };

  return {
    handleSelectCloudModel,
    handleAddCloudModel,
    handleDeleteCloudModel,
    handleLlmProviderModeChange,
    handleSelectActiveLlamaModel
  };
}

