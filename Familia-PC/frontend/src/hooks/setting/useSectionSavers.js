import { useState } from 'react';

export function useSectionSavers({ config, setConfig, onConfigSaved }) {
  const [testStatus, setTestStatus] = useState({});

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

  return {
    testStatus,
    handleTestConnection,
    handleSavePersona,
    handleSaveEndpoints
  };
}

