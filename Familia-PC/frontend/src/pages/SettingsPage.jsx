import { useState, useEffect, useCallback } from 'react';
import SettingsOverlay from '../components/SettingsOverlay';
import { Handlers, WindowService, emitWailsEvent, onWailsEvent } from '../utils/wails';
import defaultFallbackImageUrl from '../assets/model/default.png?url';

function mapBackendAssets(backendList) {
  return (backendList || []).map((item) => ({
    name: item.name,
    fileName: item.fileName,
    url: item.url,
    isDefault: false
  }));
}

function loadSelectedIndex(list, storageKey) {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return 0;
  const idx = list.findIndex((item) => item.fileName === saved || item.name === saved);
  return idx >= 0 ? idx : 0;
}

export default function SettingsPage() {
  const [avatarMode, setAvatarMode] = useState(() =>
    localStorage.getItem('familia_avatar_mode') === '2d' ? '2d' : '3d'
  );
  const [idleBrightness, setIdleBrightness] = useState(() => {
    const saved = parseFloat(localStorage.getItem('familia_pngtuber_dim'));
    return Number.isFinite(saved) ? Math.max(0.15, Math.min(0.95, saved)) : 0.45;
  });
  const [voiceVolume, setVoiceVolume] = useState(() => {
    const v = parseFloat(localStorage.getItem('familia_voice_vol'));
    return Number.isFinite(v) ? v : 1.0;
  });
  const [voicePitch, setVoicePitch] = useState(() => {
    const p = parseInt(localStorage.getItem('familia_voice_pitch'), 10);
    return Number.isFinite(p) ? p : 150;
  });
  const [wakeWordSensitivity, setWakeWordSensitivity] = useState(() => {
    const s = parseFloat(localStorage.getItem('familia_wakeword_sens'));
    return Number.isFinite(s) ? s : 0.75;
  });
  const [wakeWord, setWakeWord] = useState(() => localStorage.getItem('familia_wakeword') || '');
  const [wakeWordEnabled, setWakeWordEnabled] = useState(
    () => localStorage.getItem('familia_wakeword_enabled') !== 'false'
  );
  const [isGhostMode, setIsGhostMode] = useState(false);

  const [models, setModels] = useState([]);
  const [currentModelIndex, setCurrentModelIndex] = useState(0);
  const [images, setImages] = useState([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const broadcastPrefs = useCallback((patch) => {
    emitWailsEvent('viewer_prefs_updated', patch);
  }, []);

  const loadModels = useCallback(async () => {
    try {
      const backendList = await Handlers.SettingsHandler.GetModels();
      const list =
        backendList && backendList.length > 0
          ? mapBackendAssets(backendList)
          : [{ name: 'Default Model', fileName: 'default.vrm', url: '', isDefault: true }];
      setModels(list);
      setCurrentModelIndex(loadSelectedIndex(list, 'familia_selected_model'));
    } catch {
      setModels([{ name: 'Default Model', fileName: 'default.vrm', url: '', isDefault: true }]);
    }
  }, []);

  const loadImages = useCallback(async () => {
    try {
      const backendList = await Handlers.SettingsHandler.GetImages();
      const list =
        backendList && backendList.length > 0
          ? mapBackendAssets(backendList)
          : [{ name: 'Default', fileName: 'default.png', url: defaultFallbackImageUrl, isDefault: true }];
      setImages(list);
      setCurrentImageIndex(loadSelectedIndex(list, 'familia_selected_image'));
    } catch {
      setImages([{ name: 'Default', fileName: 'default.png', url: defaultFallbackImageUrl, isDefault: true }]);
    }
  }, []);

  useEffect(() => {
    loadModels();
    loadImages();
    WindowService.IsGhostLocked?.().then((v) => setIsGhostMode(Boolean(v))).catch(() => {});

    const cancelGhost = onWailsEvent('ghost_mode', (enabled) => {
      setIsGhostMode(Boolean(enabled));
    });
    const onFocus = () => {
      loadModels();
      loadImages();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      if (typeof cancelGhost === 'function') cancelGhost();
      window.removeEventListener('focus', onFocus);
    };
  }, [loadModels, loadImages]);

  const handleAvatarModeChange = (nextMode) => {
    const normalized = nextMode === '2d' ? '2d' : '3d';
    localStorage.setItem('familia_avatar_mode', normalized);
    setAvatarMode(normalized);
    WindowService.SetAvatarWindowMode?.(normalized);
    broadcastPrefs({ avatarMode: normalized });
  };

  const handleIdleBrightnessChange = (val) => {
    const clamped = Math.max(0.15, Math.min(0.95, parseFloat(val) || 0.45));
    setIdleBrightness(clamped);
    localStorage.setItem('familia_pngtuber_dim', String(clamped));
    broadcastPrefs({ idleBrightness: clamped });
  };

  const handleModelChange = (index) => {
    const model = models[index];
    if (!model) return;
    localStorage.setItem('familia_selected_model', model.fileName || model.name);
    setCurrentModelIndex(index);
    broadcastPrefs({ selectedModel: model.fileName || model.name });
  };

  const handleImportModel = async () => {
    const updated = await Handlers.SettingsHandler.ImportModel();
    if (updated && updated.length > 0) {
      const list = mapBackendAssets(updated);
      const last = list[list.length - 1];
      localStorage.setItem('familia_selected_model', last.fileName || last.name);
      setModels(list);
      setCurrentModelIndex(list.length - 1);
      broadcastPrefs({ reloadModels: true, selectedModel: last.fileName || last.name });
    }
  };

  const handleDeleteModel = async (fileName) => {
    await Handlers.SettingsHandler.DeleteModel(fileName);
    await loadModels();
    broadcastPrefs({ reloadModels: true });
  };

  const handleImageChange = (index) => {
    const img = images[index];
    if (!img) return;
    localStorage.setItem('familia_selected_image', img.fileName || img.name);
    setCurrentImageIndex(index);
    broadcastPrefs({ selectedImage: img.fileName || img.name });
  };

  const handleImportImage = async () => {
    const updated = await Handlers.SettingsHandler.ImportImage();
    if (updated && updated.length > 0) {
      const list = mapBackendAssets(updated);
      const last = list[list.length - 1];
      localStorage.setItem('familia_selected_image', last.fileName || last.name);
      setImages(list);
      setCurrentImageIndex(list.length - 1);
      broadcastPrefs({ reloadImages: true, selectedImage: last.fileName || last.name });
    }
  };

  const handleDeleteImage = async (fileName) => {
    await Handlers.SettingsHandler.DeleteImage(fileName);
    await loadImages();
    broadcastPrefs({ reloadImages: true });
  };

  const handleVoiceVolume = (v) => {
    setVoiceVolume(v);
    localStorage.setItem('familia_voice_vol', String(v));
    broadcastPrefs({ voiceVolume: v });
  };

  const handleVoicePitch = (p) => {
    setVoicePitch(p);
    localStorage.setItem('familia_voice_pitch', String(p));
    broadcastPrefs({ voicePitch: p });
  };

  const handleWakeSensitivity = (s) => {
    setWakeWordSensitivity(s);
    localStorage.setItem('familia_wakeword_sens', String(s));
    broadcastPrefs({ wakeWordSensitivity: s });
  };

  const handleWakeWord = (w) => {
    setWakeWord(w);
    localStorage.setItem('familia_wakeword', w);
    broadcastPrefs({ wakeWord: w });
  };

  const handleWakeWordEnabled = (e) => {
    setWakeWordEnabled(e);
    localStorage.setItem('familia_wakeword_enabled', String(e));
    broadcastPrefs({ wakeWordEnabled: e });
  };

  return (
    <SettingsOverlay
      isOpen={true}
      standaloneWindow={true}
      onClose={() => WindowService.HideSettingsWindow?.()}
      avatarMode={avatarMode}
      onChangeAvatarMode={handleAvatarModeChange}
      idleBrightness={idleBrightness}
      onIdleBrightnessChange={handleIdleBrightnessChange}
      models={models}
      currentModelIndex={currentModelIndex}
      onSelectModel={handleModelChange}
      onImportModel={handleImportModel}
      onDeleteModel={handleDeleteModel}
      onReloadModels={() => {
        loadModels();
        broadcastPrefs({ reloadModels: true });
      }}
      images={images}
      currentImageIndex={currentImageIndex}
      onSelectImage={handleImageChange}
      onImportImage={handleImportImage}
      onDeleteImage={handleDeleteImage}
      onReloadImages={() => {
        loadImages();
        broadcastPrefs({ reloadImages: true });
      }}
      voiceVolume={voiceVolume}
      setVoiceVolume={handleVoiceVolume}
      voicePitch={voicePitch}
      setVoicePitch={handleVoicePitch}
      wakeWordSensitivity={wakeWordSensitivity}
      setWakeWordSensitivity={handleWakeSensitivity}
      wakeWord={wakeWord}
      setWakeWord={handleWakeWord}
      wakeWordEnabled={wakeWordEnabled}
      setWakeWordEnabled={handleWakeWordEnabled}
      isGhostMode={isGhostMode}
      onConfigSaved={(cfg) => emitWailsEvent('config_updated', cfg)}
      onOpenOnboarding={() => {
        emitWailsEvent('open_onboarding');
        WindowService.HideSettingsWindow?.();
      }}
    />
  );
}
