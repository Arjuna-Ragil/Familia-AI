import { useState, useEffect, useRef, useCallback } from 'react';
import { useFamiliaLogic } from './familia/useFamiliaLogic';
import { useWakeWord } from './useWakeWord';
import { useAutonomousWebcam } from './useAutonomousWebcam';
import { WindowService, emitWailsEvent, onWailsEvent } from '../utils/wails';
import defaultFallbackModelUrl from '../assets/model/default.vrm?url';

const defaultImageModules = import.meta.glob('../assets/model/default.png', {
  eager: true,
  query: '?url',
  import: 'default'
});
const defaultFallbackImageUrl = defaultImageModules['../assets/model/default.png'] || '';

function mapBackendAssets(backendList) {
  return backendList.map((item) => ({
    name: item.name,
    fileName: item.fileName,
    url: item.url,
    isDefault: false
  }));
}

const WAKE_WORD_PRESETS = [
  'Yes?',
  'What is it?',
  'Hmm?',
  "I'm listening.",
  'Need something?'
];

const INTERACTION_PRESETS = {
  headpat: [
    'Hehe, that feels nice.',
    "Hey, my hair's gonna get messy.",
    'Hmm~ thank you.',
    "You're spoiling me again.",
    'That actually feels pretty soothing.',
    'Keep going, I do not mind at all.',
    'Aw, are you trying to cheer me up?',
    'Careful, or I might get sleepy.',
    'Hehe, you really like doing that, huh?',
    'Okay, okay, I appreciate the headpat.'
  ],
  head_tap: [
    'Hmm? Need something?',
    'Hey! Watch the head!',
    'Yes?',
    'Ow, hey! What was that tap for?',
    'Did you want my attention?',
    'Boop! Right back at you.',
    'Careful, my head is not a button!',
    'Whoa, gentle please!',
    'Are you checking if I am awake?',
    'Wait, what did I do?'
  ],
  poke: [
    "Don't poke me like that!",
    'Hey! That tickles!',
    'What was that for?',
    'Whoa, stop poking me!',
    'Are you bored or something?',
    'Hey! Personal space, please!',
    'If you keep poking, I am gonna complain.',
    'Quit it! Use the chat if you want to talk.',
    'Ack! You startled me!',
    'Haha, okay, you got my attention.'
  ]
};

function guessImageMime(fileName = '') {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/png';
}

export function useVrmViewerLogic() {
  const { state, actions, refs } = useFamiliaLogic();
  const { isLooking } = useAutonomousWebcam();
  const [showChatLog, setShowChatLog] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [avatarMode, setAvatarMode] = useState(() => {
    const saved = localStorage.getItem('familia_avatar_mode');
    return saved === '2d' ? '2d' : '3d';
  });
  const [loadingState, setLoadingState] = useState(() => (avatarMode === '2d' ? 'entering' : 'hidden'));
  const [isGhostMode, setIsGhostMode] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [showTextInput, setShowTextInput] = useState(false);

  const [idleBrightness, setIdleBrightness] = useState(() => {
    const saved = parseFloat(localStorage.getItem('familia_pngtuber_dim'));
    return Number.isFinite(saved) ? Math.max(0.15, Math.min(0.95, saved)) : 0.45;
  });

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
          if (cfg && cfg.onboardingCompleted === false) {
            setIsOnboardingOpen(true);
          }
        }
      } catch (err) {
        console.warn('[useVrmViewerLogic] Failed to load initial persona config:', err);
      }
    };
    loadInitialPersona();
  }, []);

  const handleOpenOnboarding = useCallback(() => {
    setIsSettingsOpen(false);
    setIsOnboardingOpen(true);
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

  // --- 3D VRM Models ---
  const [models, setModels] = useState([]);
  const [currentModelIndex, setCurrentModelIndex] = useState(0);
  const [activeModelBlobUrl, setActiveModelBlobUrl] = useState(null);
  const lastLoadedModelRef = useRef(null);
  const currentBlobUrlRef = useRef(null);

  // --- 2D PNGTuber Images ---
  const [images, setImages] = useState([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [activeImageUrl, setActiveImageUrl] = useState('');
  const lastLoadedImageRef = useRef(null);
  const currentImageBlobRef = useRef(null);

  const prepareBlobAsset = async ({
    selectedItem,
    isCancelledFn,
    lastKeyRef,
    activeUrl,
    blobUrlRef,
    setActiveUrl,
    defaultKey,
    fetchBase64,
    mimeType
  }) => {
    if (!selectedItem) return;
    const assetKey = selectedItem.isDefault ? defaultKey : (selectedItem.fileName || selectedItem.name);
    if (lastKeyRef.current === assetKey && activeUrl !== null) {
      return;
    }

    if (selectedItem.isDefault || selectedItem.url) {
      if (!isCancelledFn()) {
        lastKeyRef.current = assetKey;
        if (blobUrlRef.current) {
          URL.revokeObjectURL(blobUrlRef.current);
          blobUrlRef.current = null;
        }
        setActiveUrl(selectedItem.url || '');
      }
      return;
    }

    try {
      const base64 = await fetchBase64?.(selectedItem.fileName || selectedItem.name);
      if (base64 && !isCancelledFn()) {
        const res = await fetch(`data:${mimeType};base64,` + base64);
        const blob = await res.blob();
        const newObjectUrl = URL.createObjectURL(blob);
        if (!isCancelledFn()) {
          lastKeyRef.current = assetKey;
          if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
          }
          blobUrlRef.current = newObjectUrl;
          setActiveUrl(newObjectUrl);
        } else {
          URL.revokeObjectURL(newObjectUrl);
        }
      } else if (!isCancelledFn()) {
        lastKeyRef.current = assetKey;
        setActiveUrl(selectedItem.url || '');
      }
    } catch (err) {
      console.error('[useVrmViewerLogic] Failed preparing asset Blob URL:', err);
      if (!isCancelledFn()) {
        lastKeyRef.current = assetKey;
        setActiveUrl(selectedItem.url || '');
      }
    }
  };

  // Prepare 3D model only when 3D mode is active (keeps 2D mode GPU/RAM free).
  useEffect(() => {
    if (avatarMode !== '3d' || !models || models.length === 0) return;
    let isCancelled = false;
    const selectedModel = models[currentModelIndex];

    prepareBlobAsset({
      selectedItem: selectedModel,
      isCancelledFn: () => isCancelled,
      lastKeyRef: lastLoadedModelRef,
      activeUrl: activeModelBlobUrl,
      blobUrlRef: currentBlobUrlRef,
      setActiveUrl: setActiveModelBlobUrl,
      defaultKey: '__default_vrm__',
      fetchBase64: (fileName) => window?.go?.handlers?.SettingsHandler?.GetModelBase64?.(fileName),
      mimeType: 'application/octet-stream'
    });

    return () => {
      isCancelled = true;
    };
  }, [avatarMode, currentModelIndex, models, activeModelBlobUrl]);

  // Prepare 2D image only when 2D mode is active.
  useEffect(() => {
    if (avatarMode !== '2d' || !images || images.length === 0) return;
    let isCancelled = false;
    const selectedImg = images[currentImageIndex];

    prepareBlobAsset({
      selectedItem: selectedImg,
      isCancelledFn: () => isCancelled,
      lastKeyRef: lastLoadedImageRef,
      activeUrl: activeImageUrl,
      blobUrlRef: currentImageBlobRef,
      setActiveUrl: setActiveImageUrl,
      defaultKey: '__default_img__',
      fetchBase64: (fileName) => window?.go?.handlers?.SettingsHandler?.GetImageBase64?.(fileName),
      mimeType: guessImageMime(selectedImg?.fileName || '')
    });

    return () => {
      isCancelled = true;
    };
  }, [avatarMode, currentImageIndex, images, activeImageUrl]);

  const loadAssetListWithFallback = async ({
    fetchBackendList,
    storageKey,
    defaultEntry,
    setIndex,
    setList
  }) => {
    try {
      let backendItems = null;
      for (let attempt = 0; attempt < 15; attempt++) {
        const fn = fetchBackendList();
        if (fn) {
          backendItems = await fn();
          if (Array.isArray(backendItems)) break;
        }
        await new Promise((res) => setTimeout(res, 200));
      }

      if (Array.isArray(backendItems) && backendItems.length > 0) {
        const list = mapBackendAssets(backendItems);
        const saved = localStorage.getItem(storageKey);
        let targetIdx = 0;
        if (saved) {
          const found = list.findIndex((m) => m.fileName === saved || m.name === saved);
          if (found !== -1) targetIdx = found;
        }
        localStorage.setItem(storageKey, list[targetIdx].fileName || list[targetIdx].name);
        setIndex(targetIdx);
        setList(list);
      } else {
        localStorage.setItem(storageKey, 'Default');
        setIndex(0);
        setList([defaultEntry]);
      }
    } catch (err) {
      console.warn(`[useVrmViewerLogic] Failed loading asset list (${storageKey}), using default:`, err);
      localStorage.setItem(storageKey, 'Default');
      setIndex(0);
      setList([defaultEntry]);
    }
  };

  const loadAvailableModels = useCallback(
    () =>
      loadAssetListWithFallback({
        fetchBackendList: () => window?.go?.handlers?.SettingsHandler?.GetModels,
        storageKey: 'familia_selected_model',
        defaultEntry: { name: 'Default', url: defaultFallbackModelUrl, isDefault: true },
        setIndex: setCurrentModelIndex,
        setList: setModels
      }),
    []
  );

  const loadAvailableImages = useCallback(
    () =>
      loadAssetListWithFallback({
        fetchBackendList: () => window?.go?.handlers?.SettingsHandler?.GetImages,
        storageKey: 'familia_selected_image',
        defaultEntry: { name: 'Default', fileName: 'default.png', url: defaultFallbackImageUrl, isDefault: true },
        setIndex: setCurrentImageIndex,
        setList: setImages
      }),
    []
  );

  useEffect(() => {
    loadAvailableModels();
    loadAvailableImages();
  }, [loadAvailableModels, loadAvailableImages]);

  const handleImportModel = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.ImportModel) {
        const updated = await window.go.handlers.SettingsHandler.ImportModel();
        if (updated && updated.length > 0) {
          const list = mapBackendAssets(updated);
          const newIndex = list.length - 1;
          localStorage.setItem('familia_selected_model', list[newIndex].fileName || list[newIndex].name);
          lastLoadedModelRef.current = null;
          setModels(list);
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

  const handleImportImage = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.ImportImage) {
        const updated = await window.go.handlers.SettingsHandler.ImportImage();
        if (updated && updated.length > 0) {
          const list = mapBackendAssets(updated);
          const newIndex = list.length - 1;
          localStorage.setItem('familia_selected_image', list[newIndex].fileName || list[newIndex].name);
          lastLoadedImageRef.current = null;
          setImages(list);
          if (avatarMode === '2d') {
            setLoadingState('entering');
            setTimeout(() => setLoadingState('loading'), 50);
          }
          setCurrentImageIndex(newIndex);
        }
      }
    } catch (err) {
      console.error('[useVrmViewerLogic] Failed to import image:', err);
    }
  };

  const handleDeleteImage = async (fileName) => {
    try {
      if (window.go?.handlers?.SettingsHandler?.DeleteImage) {
        lastLoadedImageRef.current = null;
        await window.go.handlers.SettingsHandler.DeleteImage(fileName);
        await loadAvailableImages();
      }
    } catch (err) {
      console.error('[useVrmViewerLogic] Failed to delete image:', err);
    }
  };

  useEffect(() => {
    const handleGhostMode = (enabled) => {
      setIsGhostMode(Boolean(enabled));
    };

    const cancel = onWailsEvent('ghost_mode', handleGhostMode);
    return () => {
      if (typeof cancel === 'function') cancel();
    };
  }, []);

  useEffect(() => {
    WindowService.SetAvatarWindowMode?.(avatarMode);
  }, [avatarMode]);

  useEffect(() => {
    const payload = {
      chatHistory: state.chatHistory,
      characterName,
      userName
    };
    try {
      localStorage.setItem('familia_chat_history_sync', JSON.stringify(payload));
    } catch {}
    emitWailsEvent('chat_history_updated', payload);
  }, [state.chatHistory, characterName, userName]);

  useEffect(() => {
    const cancelReqHistory = onWailsEvent('request_chat_history', () => {
      emitWailsEvent('chat_history_updated', {
        chatHistory: state.chatHistory,
        characterName,
        userName
      });
    });

    const cancelConfig = onWailsEvent('config_updated', (cfg) => {
      actions.clearAudioCache?.();
      if (cfg) handleConfigSaved(cfg);
    });

    const cancelOnboarding = onWailsEvent('open_onboarding', () => {
      setIsOnboardingOpen(true);
    });

    return () => {
      if (typeof cancelReqHistory === 'function') cancelReqHistory();
      if (typeof cancelConfig === 'function') cancelConfig();
      if (typeof cancelOnboarding === 'function') cancelOnboarding();
    };
  }, [state.chatHistory, characterName, userName]);

  useEffect(() => {
    const cancelPrefs = onWailsEvent('viewer_prefs_updated', (prefs) => {
      if (!prefs) return;
      actions.clearAudioCache?.();
      if (prefs.avatarMode) {
        const nextMode = prefs.avatarMode === '2d' ? '2d' : '3d';
        setAvatarMode((prev) => {
          if (prev !== nextMode) {
            if (nextMode === '3d') {
              lastLoadedModelRef.current = null;
              setLoadingState('hidden');
            } else {
              lastLoadedImageRef.current = null;
              setLoadingState('entering');
              setTimeout(() => setLoadingState('loading'), 50);
            }
          }
          return nextMode;
        });
      }
      if (prefs.idleBrightness !== undefined) setIdleBrightness(prefs.idleBrightness);
      if (prefs.voiceVolume !== undefined) setVoiceVolume(prefs.voiceVolume);
      if (prefs.voicePitch !== undefined) setVoicePitch(prefs.voicePitch);
      if (prefs.wakeWordSensitivity !== undefined) setWakeWordSensitivity(prefs.wakeWordSensitivity);
      if (prefs.wakeWord !== undefined) setWakeWord(prefs.wakeWord);
      if (prefs.wakeWordEnabled !== undefined) setWakeWordEnabled(prefs.wakeWordEnabled);
      if (prefs.reloadModels) {
        lastLoadedModelRef.current = null;
        loadAvailableModels();
      } else if (prefs.selectedModel) {
        setModels((prev) => {
          const idx = prev.findIndex((m) => m.fileName === prefs.selectedModel || m.name === prefs.selectedModel);
          if (idx >= 0) {
            setCurrentModelIndex(idx);
          }
          return prev;
        });
      }
      if (prefs.reloadImages) {
        lastLoadedImageRef.current = null;
        loadAvailableImages();
      } else if (prefs.selectedImage) {
        setImages((prev) => {
          const idx = prev.findIndex((img) => img.fileName === prefs.selectedImage || img.name === prefs.selectedImage);
          if (idx >= 0) {
            lastLoadedImageRef.current = null;
            setLoadingState('entering');
            setTimeout(() => setLoadingState('loading'), 50);
            setCurrentImageIndex(idx);
          }
          return prev;
        });
      }
    });

    return () => {
      if (typeof cancelPrefs === 'function') cancelPrefs();
    };
  }, [loadAvailableModels, loadAvailableImages]);

  const wakeHandlingRef = useRef(false);

  const handleWakeWord = async () => {
    if (wakeHandlingRef.current) return;
    if (state.isRecording || state.isSpeaking || state.isLoading) return;
    wakeHandlingRef.current = true;
    try {
      if (state.ttsEnabled && actions.playAudio) {
        const phrase = WAKE_WORD_PRESETS[Math.floor(Math.random() * WAKE_WORD_PRESETS.length)];
        actions.startTyping?.(phrase);
        const res = await actions.playAudio(phrase, { waitForEnd: true, cache: true });
        if (res?.interrupted) {
          return;
        }
        await new Promise((r) => setTimeout(r, 120));
      }
      await actions.startRecording();
    } finally {
      wakeHandlingRef.current = false;
    }
  };

  const activeWakeWord = (wakeWord.trim() || characterName.trim().split(/\s+/)[0] || 'familia').toLowerCase();
  useWakeWord(activeWakeWord, handleWakeWord, wakeWordSensitivity, wakeWordEnabled);

  useEffect(() => {
    if (avatarMode !== '2d') {
      setLoadingState('hidden');
      return;
    }
    const timer = setTimeout(() => {
      setLoadingState('loading');
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  const handleAvatarModeChange = (nextMode) => {
    const normalized = nextMode === '2d' ? '2d' : '3d';
    if (normalized === avatarMode) return;
    localStorage.setItem('familia_avatar_mode', normalized);
    if (normalized === '3d') {
      lastLoadedModelRef.current = null;
      setLoadingState('hidden');
    } else {
      lastLoadedImageRef.current = null;
      setLoadingState('entering');
      setTimeout(() => setLoadingState('loading'), 50);
    }
    setAvatarMode(normalized);
  };

  const handleIdleBrightnessChange = (val) => {
    const clamped = Math.max(0.15, Math.min(0.95, parseFloat(val) || 0.45));
    setIdleBrightness(clamped);
    localStorage.setItem('familia_pngtuber_dim', String(clamped));
  };

  const handleModelChange = (index) => {
    if (index === currentModelIndex || !models[index]) return;
    const model = models[index];
    localStorage.setItem('familia_selected_model', model.fileName || model.name);
    setCurrentModelIndex(index);
  };

  const handleImageChange = (index) => {
    if (index === currentImageIndex || !images[index]) return;
    const img = images[index];
    localStorage.setItem('familia_selected_image', img.fileName || img.name);
    lastLoadedImageRef.current = null;
    setLoadingState('entering');
    setTimeout(() => {
      setLoadingState('loading');
    }, 50);
    setCurrentImageIndex(index);
  };

  const handleModelLoad = useCallback(() => {
    setLoadingState('hidden');
  }, []);

  const handleImageLoad = useCallback(() => {
    setTimeout(() => {
      setLoadingState('exiting');
      setTimeout(() => {
        setLoadingState('hidden');
      }, 500);
    }, 250);
  }, []);

  const lastInteractionSpeechRef = useRef(0);

  const handleCompanionInteraction = useCallback((type) => {
    const pool = INTERACTION_PRESETS[type];
    if (!pool || pool.length === 0) return;

    const now = Date.now();
    if (now - lastInteractionSpeechRef.current < 5000) return;
    if (state.isRecording || state.isSpeaking || state.isLoading) return;

    lastInteractionSpeechRef.current = now;
    const phrase = pool[Math.floor(Math.random() * pool.length)];
    actions.startTyping?.(phrase);
    if (state.ttsEnabled && actions.playAudio) {
      actions.playAudio(phrase, { cache: true }).catch(() => {});
    }
  }, [state.isRecording, state.isSpeaking, state.isLoading, state.ttsEnabled, actions]);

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
    showTextInput,
    setShowTextInput,
    uiHidden,
    setUiHidden,
    loadingState,
    isGhostMode,
    isSettingsOpen,
    setIsSettingsOpen,
    isOnboardingOpen,
    setIsOnboardingOpen,
    handleOpenOnboarding,
    avatarMode,
    handleAvatarModeChange,
    idleBrightness,
    handleIdleBrightnessChange,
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
    images,
    currentImageIndex,
    activeImageUrl,
    loadAvailableImages,
    handleImportImage,
    handleDeleteImage,
    handleImageChange,
    handleImageLoad,
    handleCompanionInteraction,
    handleFileChange,
    isLooking
  };
}
