import { useState, useEffect, useRef, useCallback } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';
import { playBase64AudioClip } from '../../utils/audioUtils';
import { useEngineInstaller } from './useEngineInstaller';

export function useTtsRunnerSettings({ isOpen, config, onModePersist, onPathSync }) {
  const [ttsConfig, setTtsConfig] = useState({
    piperPath: '',
    activeModel: 'en_GB-cori-medium.onnx',
    activeModelSpeakers: 1,
    speakerOptions: [],
    models: []
  });

  const [ttsStatus, setTtsStatus] = useState({
    downloadingModel: '',
    downloadProgress: 0,
    error: ''
  });

  const [piperDetected, setPiperDetected] = useState(false);
  const [piperBinaryName, setPiperBinaryName] = useState('');
  const [piperPathError, setPiperPathError] = useState('');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsActionMsg, setTtsActionMsg] = useState('');
  const [isTestingTts, setIsTestingTts] = useState(false);

  const saveTimerRef = useRef(null);
  const testAudioCtxRef = useRef(null);
  const testAudioSourceRef = useRef(null);

  const loadTtsRunnerConfig = async (folder = '') => {
    try {
      if (window.go?.handlers?.TtsRunnerHandler?.GetTtsRunnerConfig) {
        const fetched = await window.go.handlers.TtsRunnerHandler.GetTtsRunnerConfig(folder);
        if (fetched && fetched.piperPath) {
          setTtsConfig({
            piperPath: fetched.piperPath,
            activeModel: fetched.activeModel || 'en_GB-cori-medium.onnx',
            activeModelSpeakers: fetched.activeModelSpeakers || 1,
            speakerOptions: Array.isArray(fetched.speakerOptions) ? fetched.speakerOptions : [],
            models: Array.isArray(fetched.models) ? fetched.models : []
          });
          setPiperDetected(true);
          setPiperPathError('');
          return fetched;
        }
      }
    } catch (err) {
      console.warn('[TtsRunner] GetTtsRunnerConfig notice:', err);
    }
    return null;
  };

  const loadTtsRunnerStatus = async () => {
    try {
      if (window.go?.handlers?.TtsRunnerHandler?.GetTtsRunnerStatus) {
        const st = await window.go.handlers.TtsRunnerHandler.GetTtsRunnerStatus();
        if (st) {
          setTtsStatus({
            downloadingModel: st.downloadingModel || '',
            downloadProgress: st.downloadProgress || 0,
            error: st.error || ''
          });
        }
      }
    } catch (err) {
      console.warn('[TtsRunner] GetTtsRunnerStatus notice:', err);
    }
  };

  const verifyAndLoadPiperFolder = async (folderPath, persist = false) => {
    const trimmed = (folderPath || '').trim();
    if (!trimmed) {
      setPiperDetected(false);
      setPiperBinaryName('');
      setPiperPathError('');
      setTtsConfig((prev) => ({ ...prev, piperPath: '' }));
      return;
    }
    try {
      if (window.go?.handlers?.TtsRunnerHandler?.VerifyPiperPath) {
        const res = await window.go.handlers.TtsRunnerHandler.VerifyPiperPath(trimmed);
        if (!res?.valid) {
          setPiperDetected(false);
          setPiperBinaryName('');
          setPiperPathError(res?.error || 'piper_exe / piper executable not found in this folder.');
          setTtsConfig((prev) => ({ ...prev, piperPath: trimmed }));
          return;
        }
        const resolved = res.resolvedPath || trimmed;
        setPiperDetected(true);
        setPiperBinaryName(res.binaryName || 'piper');
        setPiperPathError('');
        setTtsConfig((prev) => ({ ...prev, piperPath: resolved }));
        onPathSync?.(resolved);
        const loadedCfg = await loadTtsRunnerConfig(resolved);
        if (persist && loadedCfg && window.go?.handlers?.TtsRunnerHandler?.SaveTtsRunnerConfig) {
          await window.go.handlers.TtsRunnerHandler.SaveTtsRunnerConfig(loadedCfg).catch(() => {});
        }
      }
    } catch (err) {
      setPiperDetected(false);
      setPiperBinaryName('');
      setPiperPathError(err?.message || String(err));
    }
  };

  const handleSelectPiperFolder = async () => {
    try {
      setTtsLoading(true);
      if (window.go?.handlers?.TtsRunnerHandler?.SelectPiperFolder) {
        const chosen = await window.go.handlers.TtsRunnerHandler.SelectPiperFolder();
        if (chosen) {
          await verifyAndLoadPiperFolder(chosen, true);
        }
      }
    } catch (err) {
      setPiperPathError(err?.message || String(err));
    } finally {
      setTtsLoading(false);
    }
  };

  const persistTtsRunnerConfig = (nextCfg) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      if (nextCfg.piperPath && window.go?.handlers?.TtsRunnerHandler?.SaveTtsRunnerConfig) {
        try {
          await window.go.handlers.TtsRunnerHandler.SaveTtsRunnerConfig(nextCfg);
        } catch (err) {
          console.warn('[TtsRunner] SaveTtsRunnerConfig notice:', err);
        }
      }
    }, 350);
  };

  const handleTtsRunnerConfigChange = (field, value) => {
    setTtsConfig((prev) => {
      const updated = { ...prev, [field]: value };
      if (piperDetected && field !== 'piperPath') {
        persistTtsRunnerConfig(updated);
      }
      return updated;
    });
  };

  const handleSelectActivePiperModel = async (fileName) => {
    const nextCfg = { ...ttsConfig, activeModel: fileName };
    setTtsConfig(nextCfg);
    if (window.go?.handlers?.TtsRunnerHandler?.SaveTtsRunnerConfig) {
      await window.go.handlers.TtsRunnerHandler.SaveTtsRunnerConfig(nextCfg).catch(() => {});
    }
    if (onModePersist) {
      await onModePersist({
        ttsProviderMode: 'local',
        piperPath: nextCfg.piperPath,
        ttsModel: fileName
      });
    }
    await loadTtsRunnerConfig(nextCfg.piperPath);
    setTtsActionMsg(`Selected voice ${fileName}`);
    setTimeout(() => setTtsActionMsg(''), 2000);
  };

  const handleDownloadPiperModel = async (fileName) => {
    if (!ttsConfig.piperPath) return;
    setTtsLoading(true);
    setTtsActionMsg(`Downloading ${fileName}...`);
    try {
      if (window.go?.handlers?.TtsRunnerHandler?.DownloadPiperModel) {
        const updatedCfg = await window.go.handlers.TtsRunnerHandler.DownloadPiperModel(ttsConfig.piperPath, fileName);
        if (updatedCfg) {
          setTtsConfig({
            piperPath: updatedCfg.piperPath,
            activeModel: fileName,
            activeModelSpeakers: updatedCfg.activeModelSpeakers || 1,
            speakerOptions: Array.isArray(updatedCfg.speakerOptions) ? updatedCfg.speakerOptions : [],
            models: Array.isArray(updatedCfg.models) ? updatedCfg.models : []
          });
        }
        if (onModePersist) {
          await onModePersist({
            ttsProviderMode: 'local',
            piperPath: updatedCfg?.piperPath || ttsConfig.piperPath,
            ttsModel: fileName
          });
        }
        setTtsActionMsg(`Downloaded ${fileName}`);
        setTimeout(() => setTtsActionMsg(''), 2500);
      }
    } catch (err) {
      setTtsActionMsg(`Download error: ${err?.message || err}`);
    } finally {
      setTtsLoading(false);
    }
  };

  const handleDeletePiperModel = async (fileName) => {
    if (!ttsConfig.piperPath || !fileName) return;
    setTtsLoading(true);
    setTtsActionMsg(`Deleting ${fileName}...`);
    try {
      if (window.go?.handlers?.TtsRunnerHandler?.DeletePiperModel) {
        const updatedCfg = await window.go.handlers.TtsRunnerHandler.DeletePiperModel(ttsConfig.piperPath, fileName);
        if (updatedCfg) {
          const nextActive = updatedCfg.activeModel || 'en_GB-cori-medium.onnx';
          const changedActive = ttsConfig.activeModel === fileName;
          setTtsConfig({
            piperPath: updatedCfg.piperPath,
            activeModel: nextActive,
            activeModelSpeakers: updatedCfg.activeModelSpeakers || 1,
            speakerOptions: Array.isArray(updatedCfg.speakerOptions) ? updatedCfg.speakerOptions : [],
            models: Array.isArray(updatedCfg.models) ? updatedCfg.models : []
          });
          if (changedActive) {
            localStorage.setItem('familia_tts_sid', '0');
            if (onModePersist) {
              await onModePersist({ ttsModel: nextActive, ttsSid: 0 });
            }
          }
        }
        setTtsActionMsg(`Deleted ${fileName}`);
        setTimeout(() => setTtsActionMsg(''), 2500);
      }
    } catch (err) {
      setTtsActionMsg(`Delete error: ${err?.message || err}`);
    } finally {
      setTtsLoading(false);
    }
  };

  const handleTestVoice = async (sampleText = 'Hello! Piper text to speech is working smoothly on Familia.') => {
    if (!window.go?.handlers?.TtsHandler?.GenerateAudio) return;
    setIsTestingTts(true);
    setTtsActionMsg('Synthesizing sample...');
    try {
      if (testAudioSourceRef.current) {
        try {
          testAudioSourceRef.current.stop();
          testAudioSourceRef.current.disconnect();
        } catch (e) {}
        testAudioSourceRef.current = null;
      }

      const sid = Number.isFinite(Number(config?.ttsSid)) ? parseInt(config.ttsSid, 10) : 0;
      const base64Audio = await window.go.handlers.TtsHandler.GenerateAudio(sampleText, sid);
      if (!base64Audio) {
        setTtsActionMsg('No audio returned');
        setIsTestingTts(false);
        return;
      }

      if (!testAudioCtxRef.current) {
        testAudioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const source = await playBase64AudioClip(base64Audio, testAudioCtxRef.current);
      if (source) {
        testAudioSourceRef.current = source;
        setTtsActionMsg('Playing sample...');
        source.onended = () => {
          setIsTestingTts(false);
          setTtsActionMsg('');
        };
      } else {
        setIsTestingTts(false);
        setTtsActionMsg('');
      }
    } catch (err) {
      setIsTestingTts(false);
      setTtsActionMsg(`Test failed: ${err?.message || err}`);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadTtsRunnerStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleStatus = (st) => {
      if (!st) return;
      setTtsStatus({
        downloadingModel: st.downloadingModel || '',
        downloadProgress: st.downloadProgress || 0,
        error: st.error || ''
      });
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('tts_status_change', handleStatus);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('tts_status_change', handleStatus);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('tts_status_change');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('tts_status_change');
      }
    };
  }, []);

  const fetchPiperOptions = useCallback(
    () => window.go?.handlers?.TtsRunnerHandler?.GetPiperEngineOptions(),
    []
  );
  const downloadPiperEngine = useCallback(
    (optionId) => window.go?.handlers?.TtsRunnerHandler?.DownloadPiperEngine(optionId),
    []
  );
  const piperEngineInstaller = useEngineInstaller({
    engineName: 'piper',
    isOpen,
    fetchOptionsFn: fetchPiperOptions,
    downloadFn: downloadPiperEngine,
    onInstalled: (cfg) => {
      if (cfg) {
        setTtsConfig(cfg);
        setPiperDetected(true);
        setPiperPathError('');
        if (cfg.piperPath && onPathSync) onPathSync(cfg.piperPath);
        setTtsActionMsg('Piper engine installed!');
        setTimeout(() => setTtsActionMsg(''), 4000);
      }
    },
    onError: (msg) => setTtsActionMsg('Engine download failed: ' + msg)
  });

  return {
    ttsConfig,
    ttsStatus,
    piperDetected,
    piperBinaryName,
    piperPathError,
    ttsLoading,
    ttsActionMsg,
    isTestingTts,
    piperEngineInstaller,
    verifyAndLoadPiperFolder,
    handleSelectPiperFolder,
    handleTtsRunnerConfigChange,
    handleSelectActivePiperModel,
    handleDownloadPiperModel,
    handleDeletePiperModel,
    handleTestVoice
  };
}
