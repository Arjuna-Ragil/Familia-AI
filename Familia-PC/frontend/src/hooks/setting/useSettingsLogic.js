import { useState, useEffect } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';
import { getDefaultConfig } from './configDefaults';
import { useVoiceAutoSave } from './useVoiceAutoSave';
import { useSectionSavers } from './useSectionSavers';
import { useLlmModeSettings } from './useLlmModeSettings';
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
  const [config, setConfig] = useState(getDefaultConfig);
  const [isImporting, setIsImporting] = useState(false);
  const [isProactiveSupported, setIsProactiveSupported] = useState(() => {
    if (typeof navigator !== 'undefined') {
      return /win/i.test(navigator.platform || navigator.userAgent || '');
    }
    return false;
  });

  const {
    networkStatus,
    loadNetworkStatus,
    generateInvite,
    pairWithInvite,
    removePeer
  } = useNetworkSettings({
    isOpen,
    characterName: config.persona?.characterName
  });
  const mcpAndTools = useMcpAndToolsSettings({ config, setConfig });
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
  const llmModeSettings = useLlmModeSettings({ config, setConfig, llamaRunner });
  const sectionSavers = useSectionSavers({ config, setConfig, onConfigSaved, loadNetworkStatus });
  useVoiceAutoSave({
    voiceVolume,
    voicePitch,
    wakeWordSensitivity,
    wakeWord,
    wakeWordEnabled,
    config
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
              webcamEnabled: backendCfg.webcamEnabled !== undefined ? backendCfg.webcamEnabled : (prev.webcamEnabled !== undefined ? prev.webcamEnabled : true),
              proactiveEnabled: Boolean(backendCfg.proactiveEnabled),
              proactiveIntervalMinutes: backendCfg.proactiveIntervalMinutes > 0 ? backendCfg.proactiveIntervalMinutes : (prev.proactiveIntervalMinutes || 30),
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
      mcpAndTools.loadSkills();
      if (window.go?.handlers?.ProactiveHandler?.IsPlatformSupported) {
        window.go.handlers.ProactiveHandler.IsPlatformSupported()
          .then((supported) => setIsProactiveSupported(Boolean(supported)))
          .catch(() => {});
      }
    }
  }, [isOpen]);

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

  const handleOpenWorkspaceFolder = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.OpenWorkspaceFolder) {
        await window.go.handlers.SettingsHandler.OpenWorkspaceFolder();
      }
    } catch (err) {
      console.error('[Settings] Failed to open workspace folder:', err);
    }
  };

  const handleResetFocusFolder = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.ResetFocusFolder) {
        await window.go.handlers.SettingsHandler.ResetFocusFolder();
      }
      setConfig(prev => ({ ...prev, focusFolder: '' }));
    } catch (err) {
      console.error('[Settings] Failed to reset focus folder:', err);
    }
  };

  useEffect(() => {
    const handleFocusChanged = (newPath) => {
      setConfig(prev => ({ ...prev, focusFolder: typeof newPath === 'string' ? newPath : '' }));
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('focus_folder_changed', handleFocusChanged);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('focus_folder_changed', handleFocusChanged);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('focus_folder_changed');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('focus_folder_changed');
      }
    };
  }, []);

  return {
    config,
    setConfig,
    isImporting,
    isProactiveSupported,
    triggerImport,
    handleOpenWorkspaceFolder,
    handleResetFocusFolder,
    networkStatus,
    loadNetworkStatus,
    generateInvite,
    pairWithInvite,
    removePeer,
    ...mcpAndTools,
    ...llamaRunner,
    ...llmModeSettings,
    ...sectionSavers
  };
}
