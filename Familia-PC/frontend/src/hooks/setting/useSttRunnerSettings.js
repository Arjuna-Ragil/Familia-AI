import { useState, useEffect, useRef, useCallback } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';
import { useEngineInstaller } from './useEngineInstaller';

export function useSttRunnerSettings({ isOpen, onModePersist, onPathSync }) {
  const [sttConfig, setSttConfig] = useState({
    whisperPath: '',
    port: 8085,
    language: 'auto',
    useGpu: false,
    threads: 4,
    activeModel: 'ggml-base.bin',
    models: []
  });

  const [sttStatus, setSttStatus] = useState({
    isRunning: false,
    pid: 0,
    port: 8085,
    activeModel: '',
    recentLogs: [],
    downloadingModel: '',
    downloadProgress: 0,
    error: ''
  });

  const [whisperDetected, setWhisperDetected] = useState(false);
  const [whisperPathError, setWhisperPathError] = useState('');
  const [sttLoading, setSttLoading] = useState(false);
  const [sttActionMsg, setSttActionMsg] = useState('');
  const saveTimerRef = useRef(null);

  const loadSttRunnerConfig = async (folder = '') => {
    try {
      if (window.go?.handlers?.SttRunnerHandler?.GetSttRunnerConfig) {
        const fetched = await window.go.handlers.SttRunnerHandler.GetSttRunnerConfig(folder);
        if (fetched && fetched.whisperPath) {
          setSttConfig({
            whisperPath: fetched.whisperPath,
            port: fetched.port || 8085,
            language: fetched.language || 'auto',
            useGpu: Boolean(fetched.useGpu),
            threads: fetched.threads || 4,
            activeModel: fetched.activeModel || 'ggml-base.bin',
            models: Array.isArray(fetched.models) ? fetched.models : []
          });
          setWhisperDetected(true);
          setWhisperPathError('');
          return fetched;
        }
      }
    } catch (err) {
      console.warn('[SttRunner] GetSttRunnerConfig notice:', err);
    }
    return null;
  };

  const loadSttRunnerStatus = async () => {
    try {
      if (window.go?.handlers?.SttRunnerHandler?.GetSttRunnerStatus) {
        const st = await window.go.handlers.SttRunnerHandler.GetSttRunnerStatus();
        if (st) {
          setSttStatus({
            isRunning: Boolean(st.isRunning),
            pid: st.pid || 0,
            port: st.port || 8085,
            activeModel: st.activeModel || '',
            recentLogs: Array.isArray(st.recentLogs) ? st.recentLogs : [],
            downloadingModel: st.downloadingModel || '',
            downloadProgress: st.downloadProgress || 0,
            error: st.error || ''
          });
        }
      }
    } catch (err) {
      console.warn('[SttRunner] GetSttRunnerStatus notice:', err);
    }
  };

  const verifyAndLoadWhisperFolder = async (folderPath) => {
    const trimmed = (folderPath || '').trim();
    if (!trimmed) {
      setWhisperDetected(false);
      setWhisperPathError('');
      setSttConfig(prev => ({ ...prev, whisperPath: '' }));
      return;
    }
    try {
      if (window.go?.handlers?.SttRunnerHandler?.VerifyWhisperPath) {
        const res = await window.go.handlers.SttRunnerHandler.VerifyWhisperPath(trimmed);
        if (!res?.valid) {
          setWhisperDetected(false);
          setWhisperPathError(res?.error || 'whisper-server executable not found in this folder.');
          setSttConfig(prev => ({ ...prev, whisperPath: trimmed }));
          return;
        }
        setWhisperDetected(true);
        setWhisperPathError('');
        const resolved = res.resolvedPath || trimmed;
        setSttConfig(prev => ({ ...prev, whisperPath: resolved }));
        onPathSync?.(resolved);
        await loadSttRunnerConfig(resolved);
      }
    } catch (err) {
      setWhisperDetected(false);
      setWhisperPathError(err?.message || String(err));
    }
  };

  const handleSelectWhisperFolder = async () => {
    try {
      setSttLoading(true);
      if (window.go?.handlers?.SttRunnerHandler?.SelectWhisperFolder) {
        const chosen = await window.go.handlers.SttRunnerHandler.SelectWhisperFolder();
        if (chosen) {
          await verifyAndLoadWhisperFolder(chosen);
        }
      }
    } catch (err) {
      setWhisperPathError(err?.message || String(err));
    } finally {
      setSttLoading(false);
    }
  };

  const persistSttRunnerConfig = (nextCfg) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      if (nextCfg.whisperPath && window.go?.handlers?.SttRunnerHandler?.SaveSttRunnerConfig) {
        try {
          await window.go.handlers.SttRunnerHandler.SaveSttRunnerConfig(nextCfg);
        } catch (err) {
          console.warn('[SttRunner] SaveSttRunnerConfig notice:', err);
        }
      }
    }, 350);
  };

  const handleSttRunnerConfigChange = (field, value) => {
    setSttConfig(prev => {
      const updated = { ...prev, [field]: value };
      if (whisperDetected && field !== 'whisperPath') {
        persistSttRunnerConfig(updated);
      }
      return updated;
    });
  };

  const handleSelectActiveWhisperModel = async (fileName) => {
    const nextCfg = { ...sttConfig, activeModel: fileName };
    setSttConfig(nextCfg);
    if (window.go?.handlers?.SttRunnerHandler?.SaveSttRunnerConfig) {
      await window.go.handlers.SttRunnerHandler.SaveSttRunnerConfig(nextCfg).catch(() => {});
    }
    if (onModePersist) {
      await onModePersist({ sttProviderMode: 'local', sttModel: fileName });
    }
    setSttActionMsg(`Selected model ${fileName}`);
    setTimeout(() => setSttActionMsg(''), 2000);
  };

  const handleDownloadWhisperModel = async (fileName) => {
    if (!sttConfig.whisperPath) return;
    setSttLoading(true);
    setSttActionMsg(`Downloading ${fileName}...`);
    try {
      if (window.go?.handlers?.SttRunnerHandler?.DownloadWhisperModel) {
        const updatedCfg = await window.go.handlers.SttRunnerHandler.DownloadWhisperModel(sttConfig.whisperPath, fileName);
        if (updatedCfg) {
          setSttConfig({
            whisperPath: updatedCfg.whisperPath,
            port: updatedCfg.port || sttConfig.port,
            language: updatedCfg.language || sttConfig.language,
            useGpu: Boolean(updatedCfg.useGpu),
            threads: updatedCfg.threads || sttConfig.threads,
            activeModel: fileName,
            models: Array.isArray(updatedCfg.models) ? updatedCfg.models : []
          });
        }
        setSttActionMsg(`Downloaded ${fileName}`);
        setTimeout(() => setSttActionMsg(''), 2500);
      }
    } catch (err) {
      setSttActionMsg(`Download error: ${err?.message || err}`);
    } finally {
      setSttLoading(false);
    }
  };

  const handleDeleteWhisperModel = async (fileName) => {
    if (!sttConfig.whisperPath || !fileName) return;
    setSttLoading(true);
    setSttActionMsg(`Deleting ${fileName}...`);
    try {
      if (window.go?.handlers?.SttRunnerHandler?.DeleteWhisperModel) {
        const updatedCfg = await window.go.handlers.SttRunnerHandler.DeleteWhisperModel(sttConfig.whisperPath, fileName);
        if (updatedCfg) {
          setSttConfig({
            whisperPath: updatedCfg.whisperPath,
            port: updatedCfg.port || sttConfig.port,
            language: updatedCfg.language || sttConfig.language,
            useGpu: Boolean(updatedCfg.useGpu),
            threads: updatedCfg.threads || sttConfig.threads,
            activeModel: updatedCfg.activeModel || 'ggml-base.bin',
            models: Array.isArray(updatedCfg.models) ? updatedCfg.models : []
          });
          if (onModePersist && sttConfig.activeModel === fileName) {
            await onModePersist({ sttModel: updatedCfg.activeModel || 'ggml-base.bin' });
          }
        }
        setSttActionMsg(`Deleted ${fileName}`);
        setTimeout(() => setSttActionMsg(''), 2500);
      }
    } catch (err) {
      setSttActionMsg(`Delete error: ${err?.message || err}`);
    } finally {
      setSttLoading(false);
    }
  };

  const handleStartWhisper = async () => {
    if (!sttConfig.whisperPath) return;
    setSttLoading(true);
    setSttActionMsg('Starting whisper-server...');
    try {
      if (window.go?.handlers?.SttRunnerHandler?.StartWhisperServer) {
        await window.go.handlers.SttRunnerHandler.StartWhisperServer(sttConfig);
        if (onModePersist) {
          await onModePersist({
            sttProviderMode: 'local',
            whisperPath: sttConfig.whisperPath,
            sttPort: sttConfig.port,
            sttLanguage: sttConfig.language,
            sttUseGpu: sttConfig.useGpu,
            sttModel: sttConfig.activeModel
          });
        }
        setSttActionMsg('');
      }
    } catch (err) {
      setSttActionMsg(`Failed: ${err?.message || err}`);
    } finally {
      setSttLoading(false);
      await loadSttRunnerStatus();
    }
  };

  const handleStopWhisper = async () => {
    setSttLoading(true);
    setSttActionMsg('Stopping whisper-server...');
    try {
      if (window.go?.handlers?.SttRunnerHandler?.StopWhisperServer) {
        await window.go.handlers.SttRunnerHandler.StopWhisperServer();
      }
      setSttActionMsg('');
    } catch (err) {
      setSttActionMsg(`Stop error: ${err?.message || err}`);
    } finally {
      setSttLoading(false);
      await loadSttRunnerStatus();
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadSttRunnerStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleStatus = (st) => {
      if (!st) return;
      setSttStatus({
        isRunning: Boolean(st.isRunning),
        pid: st.pid || 0,
        port: st.port || 8085,
        activeModel: st.activeModel || '',
        recentLogs: Array.isArray(st.recentLogs) ? st.recentLogs : [],
        downloadingModel: st.downloadingModel || '',
        downloadProgress: st.downloadProgress || 0,
        error: st.error || ''
      });
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('stt_status_change', handleStatus);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('stt_status_change', handleStatus);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('stt_status_change');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('stt_status_change');
      }
    };
  }, []);

  const fetchWhisperOptions = useCallback(
    () => window.go?.handlers?.SttRunnerHandler?.GetWhisperEngineOptions(),
    []
  );
  const downloadWhisperEngine = useCallback(
    (optionId) => window.go?.handlers?.SttRunnerHandler?.DownloadWhisperEngine(optionId),
    []
  );
  const whisperEngineInstaller = useEngineInstaller({
    engineName: 'whisper',
    isOpen,
    fetchOptionsFn: fetchWhisperOptions,
    downloadFn: downloadWhisperEngine,
    onInstalled: (cfg) => {
      if (cfg) {
        setSttConfig(cfg);
        setWhisperDetected(true);
        setWhisperPathError('');
        if (cfg.whisperPath && onPathSync) onPathSync(cfg.whisperPath);
        setSttActionMsg('whisper.cpp engine installed!');
        setTimeout(() => setSttActionMsg(''), 4000);
      }
    },
    onError: (msg) => setSttActionMsg('Engine download failed: ' + msg)
  });

  return {
    sttConfig,
    sttStatus,
    whisperDetected,
    whisperPathError,
    sttLoading,
    sttActionMsg,
    whisperEngineInstaller,
    verifyAndLoadWhisperFolder,
    handleSelectWhisperFolder,
    handleSttRunnerConfigChange,
    handleSelectActiveWhisperModel,
    handleDownloadWhisperModel,
    handleDeleteWhisperModel,
    handleStartWhisper,
    handleStopWhisper
  };
}
