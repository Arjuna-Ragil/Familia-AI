import { useState, useRef, useEffect } from 'react';

export function useSectionSavers({ config, setConfig, onConfigSaved, loadNetworkStatus }) {
  const [testStatus, setTestStatus] = useState({});
  const configRef = useRef(config);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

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

  const persistPatch = async (patch, label, { notifySaved = true } = {}) => {
    try {
      let nextConfig = {
        ...configRef.current,
        ...patch
      };

      if (window.go?.handlers?.SettingsHandler?.PatchConfig) {
        const merged = await window.go.handlers.SettingsHandler.PatchConfig(patch);
        if (merged) {
          nextConfig = {
            ...nextConfig,
            ...merged
          };
        }
      } else if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(nextConfig);
      }

      configRef.current = nextConfig;
      setConfig(prev => ({
        ...prev,
        ...nextConfig
      }));

      if (notifySaved && onConfigSaved) {
        onConfigSaved(nextConfig);
      }
      return nextConfig;
    } catch (err) {
      console.error(`[Settings] Failed to update ${label}:`, err);
      throw err;
    }
  };

  const handleSavePersona = async (newPersona) => {
    const prevCharName = (configRef.current.persona?.characterName || '').trim().toLowerCase();
    const nextCharName = (newPersona?.characterName || '').trim().toLowerCase();

    await persistPatch({ persona: newPersona }, 'persona');

    if (newPersona?.characterName) {
      localStorage.setItem('familia_char_name', newPersona.characterName);
    }
    if (newPersona?.userName) {
      localStorage.setItem('familia_user_name', newPersona.userName);
    }

    if (prevCharName !== nextCharName && loadNetworkStatus) {
      await loadNetworkStatus(false);
    }
    return true;
  };

  const handleSaveEndpoints = async (newEndpoints) => {
    return saveConfigPatch(
      {
        searchServerUrl: newEndpoints.searchServerUrl
      },
      'searchServerUrl'
    );
  };

  const saveConfigPatch = async (patch, label) => {
    await persistPatch(patch, label);
    return true;
  };

  const handleToggleWebcam = (enabled) => saveConfigPatch({ webcamEnabled: enabled }, 'webcamEnabled');

  const handleUpdateProactiveSettings = (enabled, intervalMinutes) =>
    saveConfigPatch(
      {
        proactiveEnabled: Boolean(enabled),
        proactiveIntervalMinutes: Number(intervalMinutes) || 30
      },
      'proactiveSettings'
    );

  const handleUpdateMemorySettings = (memoryEnabled, autoDistillMemory) =>
    saveConfigPatch(
      {
        memoryEnabled: Boolean(memoryEnabled),
        autoDistillMemory: Boolean(autoDistillMemory)
      },
      'memorySettings'
    );

  const handleSaveSttSettings = (sttPatch) =>
    saveConfigPatch(sttPatch || {}, 'sttSettings');

  const handleSaveTtsSettings = (ttsPatch) =>
    saveConfigPatch(ttsPatch || {}, 'ttsSettings');

  return {
    testStatus,
    saveConfigPatch,
    handleTestConnection,
    handleSavePersona,
    handleSaveEndpoints,
    handleToggleWebcam,
    handleUpdateProactiveSettings,
    handleUpdateMemorySettings,
    handleSaveSttSettings,
    handleSaveTtsSettings
  };
}

