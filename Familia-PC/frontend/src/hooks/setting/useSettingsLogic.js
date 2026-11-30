import { useState, useEffect } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';
import { getDefaultConfig } from './configDefaults';
import { useVoiceAutoSave } from './useVoiceAutoSave';
import { useSectionSavers } from './useSectionSavers';
import { useLlmModeSettings } from './useLlmModeSettings';
import { useNetworkSettings } from './useNetworkSettings';
import { useMcpAndToolsSettings } from './useMcpAndToolsSettings';
import { useLlamaRunnerSettings } from './useLlamaRunnerSettings';
import { useSttRunnerSettings } from './useSttRunnerSettings';
import { useTtsRunnerSettings } from './useTtsRunnerSettings';

export function useSettingsLogic({
  isOpen,
  voiceVolume,
  voicePitch,
  wakeWordSensitivity,
  wakeWord,
  wakeWordEnabled,
  onConfigSaved,
  onImportModel,
  onImportImage
}) {
  const [config, setConfig] = useState(getDefaultConfig);
  const [isImporting, setIsImporting] = useState(false);
  const [quickStarting, setQuickStarting] = useState(false);
  const [quickActionMsg, setQuickActionMsg] = useState('');
  const [memoryStatus, setMemoryStatus] = useState({
    memoryEnabled: true,
    autoDistillMemory: false,
    memoryDir: '',
    pendingSessions: 0,
    isDistilling: false,
    lastDistillInfo: '',
    lastError: ''
  });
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
  const sectionSavers = useSectionSavers({ config, setConfig, onConfigSaved, loadNetworkStatus });
  const mcpAndTools = useMcpAndToolsSettings({
    config,
    setConfig,
    saveConfigPatch: sectionSavers.saveConfigPatch
  });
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
    },
    onPathSync: (llamaPath) => {
      setConfig(prev => ({ ...prev, llamaPath }));
    }
  });
  const llmModeSettings = useLlmModeSettings({
    config,
    setConfig,
    llamaRunner,
    saveConfigPatch: sectionSavers.saveConfigPatch
  });
  const sttRunner = useSttRunnerSettings({
    isOpen,
    onModePersist: (patch) => sectionSavers.handleSaveSttSettings(patch),
    onPathSync: (whisperPath) => {
      setConfig(prev => ({ ...prev, whisperPath }));
    }
  });
  const ttsRunner = useTtsRunnerSettings({
    isOpen,
    config,
    onModePersist: (patch) => sectionSavers.handleSaveTtsSettings(patch),
    onPathSync: (piperPath) => {
      setConfig(prev => ({ ...prev, piperPath }));
    }
  });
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
              memoryEnabled: backendCfg.memoryEnabled !== undefined ? Boolean(backendCfg.memoryEnabled) : true,
              autoDistillMemory: Boolean(backendCfg.autoDistillMemory),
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
          if (backendCfg.whisperPath) {
            sttRunner.verifyAndLoadWhisperFolder(backendCfg.whisperPath);
          }
          if (backendCfg.piperPath) {
            ttsRunner.verifyAndLoadPiperFolder(backendCfg.piperPath);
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

  const triggerImportImage = async () => {
    if (isImporting) return;
    setIsImporting(true);
    try {
      if (onImportImage) {
        await onImportImage();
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

  const loadMemoryStatus = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.GetMemoryStatus) {
        const st = await window.go.handlers.SettingsHandler.GetMemoryStatus();
        if (st) setMemoryStatus(st);
      }
    } catch (err) {
      console.warn('[Settings] Failed to load memory status:', err);
    }
  };

  const handleOpenMemoryFolder = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.OpenMemoryFolder) {
        await window.go.handlers.SettingsHandler.OpenMemoryFolder();
      }
    } catch (err) {
      console.error('[Settings] Failed to open memory folder:', err);
    }
  };

  const handleDistillMemoryNow = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.DistillPendingMemoriesNow) {
        const st = await window.go.handlers.SettingsHandler.DistillPendingMemoriesNow();
        if (st) setMemoryStatus(st);
      }
    } catch (err) {
      console.warn('[Settings] Memory distillation warning:', err);
      await loadMemoryStatus();
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadMemoryStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleFocusChanged = (newPath) => {
      setConfig(prev => ({ ...prev, focusFolder: typeof newPath === 'string' ? newPath : '' }));
    };
    const handleMemoryStatus = (st) => {
      if (st) setMemoryStatus(st);
    };

    let cancelFocus;
    let cancelMemory;
    if (typeof EventsOn === 'function') {
      cancelFocus = EventsOn('focus_folder_changed', handleFocusChanged);
      cancelMemory = EventsOn('memory_status_updated', handleMemoryStatus);
    } else if (window.runtime?.EventsOn) {
      cancelFocus = window.runtime.EventsOn('focus_folder_changed', handleFocusChanged);
      cancelMemory = window.runtime.EventsOn('memory_status_updated', handleMemoryStatus);
    }

    return () => {
      if (typeof cancelFocus === 'function') {
        cancelFocus();
      } else if (typeof EventsOff === 'function') {
        EventsOff('focus_folder_changed');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('focus_folder_changed');
      }
      if (typeof cancelMemory === 'function') {
        cancelMemory();
      } else if (typeof EventsOff === 'function') {
        EventsOff('memory_status_updated');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('memory_status_updated');
      }
    };
  }, []);

  const handleQuickStartAll = async () => {
    setQuickStarting(true);
    setQuickActionMsg('');
    const started = [];
    const skipped = [];

    try {
      if ((config.llmProviderMode || 'local') === 'local') {
        if (!llamaRunner.llamaStatus?.isRunning) {
          if (llamaRunner.llamaDetected && llamaRunner.llamaConfig?.activeModel) {
            await llamaRunner.handleStartLlama();
            started.push('LLM');
          } else {
            skipped.push('LLM');
          }
        }
      }

      if (config.sttProviderMode !== 'cloud') {
        const sttModelReady = (sttRunner.sttConfig?.models || []).some(
          (m) => m.fileName === sttRunner.sttConfig?.activeModel && m.downloaded
        );
        if (!sttRunner.sttStatus?.isRunning) {
          if (sttRunner.whisperDetected && sttModelReady) {
            await sttRunner.handleStartWhisper();
            started.push('STT');
          } else {
            skipped.push('STT');
          }
        }
      }

      if (started.length > 0 && skipped.length === 0) {
        setQuickActionMsg(`Started ${started.join(' & ')}`);
      } else if (started.length > 0) {
        setQuickActionMsg(`Started ${started.join(' & ')} (${skipped.join(', ')} not configured)`);
      } else if (skipped.length > 0) {
        setQuickActionMsg(`Configure ${skipped.join(', ')} below first`);
      } else {
        setQuickActionMsg('All active local servers already running');
      }
    } finally {
      setQuickStarting(false);
      setTimeout(() => setQuickActionMsg(''), 4000);
    }
  };

  const handleQuickStopAll = async () => {
    setQuickStarting(true);
    try {
      const tasks = [];
      if (llamaRunner.llamaStatus?.isRunning) {
        tasks.push(llamaRunner.handleStopLlama());
      }
      if (sttRunner.sttStatus?.isRunning) {
        tasks.push(sttRunner.handleStopWhisper());
      }
      await Promise.allSettled(tasks);
      setQuickActionMsg('Stopped running local servers');
    } finally {
      setQuickStarting(false);
      setTimeout(() => setQuickActionMsg(''), 3000);
    }
  };

  return {
    config,
    setConfig,
    isImporting,
    triggerImport,
    triggerImportImage,
    isProactiveSupported,
    quickStarting,
    quickActionMsg,
    handleQuickStartAll,
    handleQuickStopAll,
    handleResetFocusFolder,
    memoryStatus,
    handleOpenMemoryFolder,
    handleDistillMemoryNow,
    networkStatus,
    loadNetworkStatus,
    generateInvite,
    pairWithInvite,
    removePeer,
    ...mcpAndTools,
    ...llamaRunner,
    ...sttRunner,
    ...ttsRunner,
    ...llmModeSettings,
    ...sectionSavers
  };
}
