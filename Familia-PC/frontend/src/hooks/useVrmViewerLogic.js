import { useState, useEffect, useRef, useCallback } from 'react';
import { useFamiliaLogic } from './familia/useFamiliaLogic';
import { useWakeWord } from './useWakeWord';
import { useAutonomousWebcam } from './useAutonomousWebcam';
import { EventsOn, EventsOff } from '../../wailsjs/runtime/runtime';
import defaultFallbackModelUrl from '../assets/model/default.vrm?url';

export function useVrmViewerLogic() {
  const { state, actions, refs } = useFamiliaLogic();
  const { isLooking } = useAutonomousWebcam();
  const [showChatLog, setShowChatLog] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [loadingState, setLoadingState] = useState('entering');
  const [isGhostMode, setIsGhostMode] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [voiceVolume, setVoiceVolume] = useState(() => {
    const saved = localStorage.getItem('familia_voice_vol');
    if (saved === null) {
      localStorage.setItem('familia_voice_vol', '1.0');
      return 1.0;
    }
    return parseFloat(saved);
  });
  const [voicePitch, setVoicePitch] = useState(() => {
    const saved = localStorage.getItem('familia_voice_pitch');
    if (saved === null) {
      localStorage.setItem('familia_voice_pitch', '150');
      return 150;
    }
    return parseInt(saved, 10);
  });
  const [wakeWordSensitivity, setWakeWordSensitivity] = useState(() => {
    const saved = localStorage.getItem('familia_wakeword_sens');
    if (saved === null) {
      localStorage.setItem('familia_wakeword_sens', '0.75');
      return 0.75;
    }
    return parseFloat(saved);
  });
  const [wakeWord, setWakeWord] = useState(() => {
    const saved = localStorage.getItem('familia_wakeword');
    if (saved === null) {
      localStorage.setItem('familia_wakeword', '');
      return '';
    }
    return saved;
  });
  const [wakeWordEnabled, setWakeWordEnabled] = useState(() => {
    const saved = localStorage.getItem('familia_wakeword_enabled');
    if (saved === null) {
      localStorage.setItem('familia_wakeword_enabled', 'true');
      return true;
    }
    return saved !== 'false';
  });
  const [characterName, setCharacterName] = useState(() => {
    const saved = localStorage.getItem('familia_char_name');
    if (saved === null) {
      localStorage.setItem('familia_char_name', 'Familia');
      return 'Familia';
    }
    return saved;
  });
  const [userName, setUserName] = useState(() => {
    const saved = localStorage.getItem('familia_user_name');
    if (saved === null) {
      localStorage.setItem('familia_user_name', 'You');
      return 'You';
    }
    return saved;
  });

  useEffect(() => {
    if (localStorage.getItem('familia_tts_sid') === null) {
      localStorage.setItem('familia_tts_sid', '0');
    }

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
          if (cfg?.ttsSid !== undefined) {
            if (localStorage.getItem('familia_tts_sid') === null || localStorage.getItem('familia_tts_sid') === '0') {
              localStorage.setItem('familia_tts_sid', String(cfg.ttsSid));
            }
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

  const [models, setModels] = useState([]);
  const [currentModelIndex, setCurrentModelIndex] = useState(0);
  const [activeModelBlobUrl, setActiveModelBlobUrl] = useState(null);

  const lastLoadedModelRef = useRef(null);
  const currentBlobUrlRef = useRef(null);

  useEffect(() => {
    let isCancelled = false;

    const prepareModel = async () => {
      if (!models || models.length === 0) return;
      const selectedModel = models[currentModelIndex];
      if (!selectedModel) return;

      const modelKey = selectedModel.isDefault ? '__default__' : (selectedModel.fileName || selectedModel.name);
      if (lastLoadedModelRef.current === modelKey && activeModelBlobUrl) {
        return;
      }

      if (selectedModel.isDefault) {
        if (!isCancelled) {
          lastLoadedModelRef.current = modelKey;
          if (currentBlobUrlRef.current) {
            URL.revokeObjectURL(currentBlobUrlRef.current);
            currentBlobUrlRef.current = null;
          }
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
          const newObjectUrl = URL.createObjectURL(blob);
          if (!isCancelled) {
            lastLoadedModelRef.current = modelKey;
            if (currentBlobUrlRef.current) {
              URL.revokeObjectURL(currentBlobUrlRef.current);
            }
            currentBlobUrlRef.current = newObjectUrl;
            setActiveModelBlobUrl(newObjectUrl);
          } else {
            URL.revokeObjectURL(newObjectUrl);
          }
        } else if (!isCancelled) {
          lastLoadedModelRef.current = modelKey;
          setActiveModelBlobUrl(selectedModel.url);
        }
      } catch (err) {
        console.error('[useVrmViewerLogic] Failed preparing VRM Blob URL:', err);
        if (!isCancelled) {
          lastLoadedModelRef.current = modelKey;
          setActiveModelBlobUrl(selectedModel.url);
        }
      }
    };

    prepareModel();

    return () => {
      isCancelled = true;
    };
  }, [currentModelIndex, models, activeModelBlobUrl]);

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

      if (Array.isArray(backendModels) && backendModels.length > 0) {
        const list = backendModels.map(m => ({
          name: m.name,
          fileName: m.fileName,
          url: m.url,
          isDefault: false
        }));

        const savedModel = localStorage.getItem('familia_selected_model');
        let targetIdx = 0;
        if (savedModel) {
          const found = list.findIndex(m => m.fileName === savedModel || m.name === savedModel);
          if (found !== -1) {
            targetIdx = found;
          }
        }

        localStorage.setItem('familia_selected_model', list[targetIdx].fileName || list[targetIdx].name);
        setCurrentModelIndex(targetIdx);
        setModels(list);
      } else {
        const defaultList = [{ name: 'Default', url: defaultFallbackModelUrl, isDefault: true }];
        localStorage.setItem('familia_selected_model', 'Default');
        setCurrentModelIndex(0);
        setModels(defaultList);
      }
    } catch (err) {
      console.warn('[useVrmViewerLogic] Failed to load models from backend, using default fallback:', err);
      const defaultList = [{ name: 'Default', url: defaultFallbackModelUrl, isDefault: true }];
      localStorage.setItem('familia_selected_model', 'Default');
      setCurrentModelIndex(0);
      setModels(defaultList);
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
          const list = updated.map(m => ({
            name: m.name,
            fileName: m.fileName,
            url: m.url,
            isDefault: false
          }));
          const newIndex = list.length - 1;
          localStorage.setItem('familia_selected_model', list[newIndex].fileName || list[newIndex].name);
          lastLoadedModelRef.current = null;
          setModels(list);
          setLoadingState('entering');
          setTimeout(() => {
            setLoadingState('loading');
          }, 50);
          setCurrentModelIndex(newIndex);
        }
      }
    } catch (err) {
      console.error('[useVrmViewerLogic] Failed to import model:', err);
    }
  };

  const handleDeleteModel = async (fileName) => {
    try {
      if (window.go?.handlers?.SettingsHandler?.DeleteModel) {
        lastLoadedModelRef.current = null;
        await window.go.handlers.SettingsHandler.DeleteModel(fileName);
        await loadAvailableModels();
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
    if (index === currentModelIndex || !models[index]) return;
    const model = models[index];
    localStorage.setItem('familia_selected_model', model.fileName || model.name);
    setLoadingState('entering');
    setTimeout(() => {
      setLoadingState('loading');
    }, 50);
    setCurrentModelIndex(index);
  };

  const handleModelLoad = useCallback(() => {
    setTimeout(() => {
      setLoadingState('exiting');
      setTimeout(() => {
        setLoadingState('hidden');
      }, 700);
    }, 2000);
  }, []);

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
    handleFileChange,
    isLooking
  };
}

