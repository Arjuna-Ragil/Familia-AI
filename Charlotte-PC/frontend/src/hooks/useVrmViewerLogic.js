import { useState, useEffect } from 'react';
import { useFamiliaLogic } from './familia/useFamiliaLogic';
import { useWakeWord } from './useWakeWord';
import { EventsOn, EventsOff } from '../../wailsjs/runtime/runtime';
import defaultFallbackModelUrl from '../assets/model/default.vrm?url';

export function useVrmViewerLogic() {
  const { state, actions, refs } = useFamiliaLogic();
  const [showChatLog, setShowChatLog] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [loadingState, setLoadingState] = useState('entering');
  const [isGhostMode, setIsGhostMode] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [voiceVolume, setVoiceVolume] = useState(() => {
    const saved = localStorage.getItem('familia_voice_vol');
    return saved !== null ? parseFloat(saved) : 1.0;
  });
  const [voicePitch, setVoicePitch] = useState(() => {
    const saved = localStorage.getItem('familia_voice_pitch');
    return saved !== null ? parseInt(saved, 10) : 150;
  });
  const [wakeWordSensitivity, setWakeWordSensitivity] = useState(() => {
    const saved = localStorage.getItem('familia_wakeword_sens');
    return saved !== null ? parseFloat(saved) : 0.75;
  });
  const [wakeWord, setWakeWord] = useState(() => localStorage.getItem('familia_wakeword') || '');
  const [wakeWordEnabled, setWakeWordEnabled] = useState(() => localStorage.getItem('familia_wakeword_enabled') !== 'false');
  const [characterName, setCharacterName] = useState(() => localStorage.getItem('familia_char_name') || 'Familia');
  const [userName, setUserName] = useState(() => localStorage.getItem('familia_user_name') || 'You');

  useEffect(() => {
    const loadInitialPersona = async () => {
      try {
        if (window?.go?.handlers?.SettingsHandler?.GetConfig) {
          const cfg = await window.go.handlers.SettingsHandler.GetConfig();
          if (cfg?.persona?.characterName) {
            setCharacterName(cfg.persona.characterName);
            localStorage.setItem('familia_char_name', cfg.persona.characterName);
          }
          if (cfg?.persona?.userName) {
            setUserName(cfg.persona.userName);
            localStorage.setItem('familia_user_name', cfg.persona.userName);
          }
        }
      } catch (err) {
        console.warn('[useVrmViewerLogic] Failed to load initial persona config:', err);
      }
    };
    loadInitialPersona();
  }, []);

  const handleConfigSaved = (newConfig) => {
    if (newConfig?.persona?.characterName) {
      setCharacterName(newConfig.persona.characterName);
      localStorage.setItem('familia_char_name', newConfig.persona.characterName);
    }
    if (newConfig?.persona?.userName) {
      setUserName(newConfig.persona.userName);
      localStorage.setItem('familia_user_name', newConfig.persona.userName);
    }
  };

  const [models, setModels] = useState([
    { name: 'Default', url: defaultFallbackModelUrl, isDefault: true }
  ]);
  const [currentModelIndex, setCurrentModelIndex] = useState(0);
  const [activeModelBlobUrl, setActiveModelBlobUrl] = useState(defaultFallbackModelUrl);

  useEffect(() => {
    let activeObjectUrl = null;
    let isCancelled = false;

    const prepareModel = async () => {
      const selectedModel = models[currentModelIndex];
      if (!selectedModel) return;

      if (selectedModel.isDefault) {
        if (!isCancelled) {
          setActiveModelBlobUrl(selectedModel.url);
        }
        return;
      }

      try {
        const fileName = selectedModel.fileName || selectedModel.name + '.vrm';
        let base64 = null;
        if (window?.go?.handlers?.SettingsHandler?.GetModelBase64) {
          base64 = await window.go.handlers.SettingsHandler.GetModelBase64(fileName);
        }

        if (base64 && !isCancelled) {
          const res = await fetch("data:application/octet-stream;base64," + base64);
          const blob = await res.blob();
          activeObjectUrl = URL.createObjectURL(blob);
          if (!isCancelled) {
            setActiveModelBlobUrl(activeObjectUrl);
          }
        } else if (!isCancelled) {
          setActiveModelBlobUrl(selectedModel.url);
        }
      } catch (err) {
        console.error('[useVrmViewerLogic] Failed preparing VRM Blob URL:', err);
        if (!isCancelled) {
          setActiveModelBlobUrl(selectedModel.url);
        }
      }
    };

    prepareModel();

    return () => {
      isCancelled = true;
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
    };
  }, [currentModelIndex, models]);

  const loadAvailableModels = async () => {
    try {
      let backendModels = null;
      for (let attempt = 0; attempt < 15; attempt++) {
        if (window?.go?.handlers?.SettingsHandler?.GetModels) {
          backendModels = await window.go.handlers.SettingsHandler.GetModels();
          if (Array.isArray(backendModels)) {
            break;
          }
        }
        await new Promise(res => setTimeout(res, 200));
      }

      if (backendModels && backendModels.length > 0) {
        setModels(backendModels.map(m => ({
          name: m.name,
          fileName: m.fileName,
          url: m.url,
          isDefault: false
        })));
      } else {
        setModels([{ name: 'Default', url: defaultFallbackModelUrl, isDefault: true }]);
      }
    } catch (err) {
      console.warn('[useVrmViewerLogic] Failed to load models from backend:', err);
    }
  };

  useEffect(() => {
    loadAvailableModels();
  }, []);

  const handleImportModel = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.ImportModel) {
        const updated = await window.go.handlers.SettingsHandler.ImportModel();
        if (updated && updated.length > 0) {
          setModels(updated.map(m => ({
            name: m.name,
            fileName: m.fileName,
            url: m.url,
            isDefault: false
          })));
          handleModelChange(updated.length - 1);
        }
      }
    } catch (err) {
      console.error('[useVrmViewerLogic] Failed to import model:', err);
    }
  };

  const handleDeleteModel = async (fileName) => {
    try {
      if (window.go?.handlers?.SettingsHandler?.DeleteModel) {
        await window.go.handlers.SettingsHandler.DeleteModel(fileName);
        await loadAvailableModels();
        setCurrentModelIndex(0);
      }
    } catch (err) {
      console.error('[useVrmViewerLogic] Failed to delete model:', err);
    }
  };

  useEffect(() => {
    const handleGhostMode = (enabled) => {
      setIsGhostMode(Boolean(enabled));
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('ghost_mode', handleGhostMode);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('ghost_mode', handleGhostMode);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('ghost_mode');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('ghost_mode');
      }
    };
  }, []);

  const handleWakeWord = () => {
    actions.startRecording();
  };

  const activeWakeWord = (wakeWord.trim() || characterName.trim().split(/\s+/)[0] || 'familia').toLowerCase();
  useWakeWord(activeWakeWord, handleWakeWord, wakeWordSensitivity, wakeWordEnabled);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoadingState('loading');
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  const handleModelChange = (index) => {
    if (index === currentModelIndex) return;
    setLoadingState('entering');
    setTimeout(() => {
      setLoadingState('loading');
    }, 50);
    setCurrentModelIndex(index);
  };

  const handleModelLoad = () => {
    setTimeout(() => {
      setLoadingState('exiting');
      setTimeout(() => {
        setLoadingState('hidden');
      }, 700);
    }, 2000);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      if (isImage) {
        actions.setSelectedImage(event.target.result);
      } else {
        actions.setSelectedDocument({
          name: file.name,
          base64: event.target.result,
          size: file.size
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return {
    state,
    actions,
    refs,
    showChatLog,
    setShowChatLog,
    uiHidden,
    setUiHidden,
    loadingState,
    isGhostMode,
    isSettingsOpen,
    setIsSettingsOpen,
    voiceVolume,
    setVoiceVolume,
    voicePitch,
    setVoicePitch,
    wakeWordSensitivity,
    setWakeWordSensitivity,
    wakeWord,
    setWakeWord,
    wakeWordEnabled,
    setWakeWordEnabled,
    characterName,
    userName,
    handleConfigSaved,
    models,
    currentModelIndex,
    activeModelBlobUrl,
    loadAvailableModels,
    handleImportModel,
    handleDeleteModel,
    handleModelChange,
    handleModelLoad,
    handleFileChange
  };
}

