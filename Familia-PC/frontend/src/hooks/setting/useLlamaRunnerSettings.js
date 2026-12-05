import { useState, useEffect, useRef, useCallback } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';
import { useEngineInstaller } from './useEngineInstaller';

export function useLlamaRunnerSettings({ isOpen, onServerRunning, onModelChange, onPathSync }) {
  const [llamaConfig, setLlamaConfig] = useState({
    llamaPath: '',
    contextSize: 8192,
    parallel: 1,
    gpuLayers: 99,
    sleepIdleSeconds: 900,
    port: 8080,
    activeModel: '',
    models: []
  });

  const [llamaStatus, setLlamaStatus] = useState({
    isRunning: false,
    pid: 0,
    port: 8080,
    activeModel: '',
    recentLogs: [],
    error: ''
  });

  const [llamaDetected, setLlamaDetected] = useState(false);
  const [llamaPathError, setLlamaPathError] = useState('');
  const [llamaLoading, setLlamaLoading] = useState(false);
  const [llamaActionMsg, setLlamaActionMsg] = useState('');

  const loadLlamaConfig = async (folder = '') => {
    try {
      if (window.go?.handlers?.LlmRunnerHandler?.GetLlamaConfig) {
        const fetchedCfg = await window.go.handlers.LlmRunnerHandler.GetLlamaConfig(folder);
        if (fetchedCfg && fetchedCfg.llamaPath) {
          setLlamaConfig({
            llamaPath: fetchedCfg.llamaPath,
            contextSize: fetchedCfg.contextSize || 8192,
            parallel: fetchedCfg.parallel || 1,
            gpuLayers: fetchedCfg.gpuLayers || 99,
            sleepIdleSeconds: fetchedCfg.sleepIdleSeconds || 900,
            port: fetchedCfg.port || 8080,
            activeModel: fetchedCfg.activeModel || (fetchedCfg.models?.[0]?.alias || ''),
            models: Array.isArray(fetchedCfg.models) ? fetchedCfg.models : []
          });
          setLlamaDetected(true);
          setLlamaPathError('');
          if (fetchedCfg.activeModel && onModelChange) {
            onModelChange(fetchedCfg.activeModel);
          }
          return fetchedCfg;
        }
      }
    } catch (err) {
      console.warn('[LlmRunner] GetLlamaConfig notice:', err);
    }
    return null;
  };

  const loadLlamaStatus = async () => {
    try {
      if (window.go?.handlers?.LlmRunnerHandler?.GetLlamaStatus) {
        const st = await window.go.handlers.LlmRunnerHandler.GetLlamaStatus();
        if (st) {
          setLlamaStatus({
            isRunning: Boolean(st.isRunning),
            pid: st.pid || 0,
            port: st.port || 8080,
            activeModel: st.activeModel || '',
            recentLogs: Array.isArray(st.recentLogs) ? st.recentLogs : [],
            error: st.error || ''
          });
        }
      }
    } catch (err) {
      console.warn('[LlmRunner] GetLlamaStatus notice:', err);
    }
  };

  const verifyAndLoadLlamaFolder = async (folderPath) => {
    const trimmed = (folderPath || '').trim();
    if (!trimmed) {
      setLlamaDetected(false);
      setLlamaPathError('');
      setLlamaConfig(prev => ({ ...prev, llamaPath: '' }));
      return;
    }
    try {
      if (window.go?.handlers?.LlmRunnerHandler?.VerifyLlamaPath) {
        const res = await window.go.handlers.LlmRunnerHandler.VerifyLlamaPath(trimmed);
        const valid = Boolean(res?.valid ?? (Array.isArray(res) ? res[0] : res));
        const resolvedPath = res?.resolvedPath || (Array.isArray(res) ? res[1] : trimmed);
        const errMsg = res?.error || (Array.isArray(res) ? res[2] : (res?.errMsg || ''));

        if (!valid) {
          setLlamaDetected(false);
          setLlamaPathError(errMsg || 'llama-server executable tidak ditemukan di folder ini.');
          setLlamaConfig(prev => ({ ...prev, llamaPath: trimmed }));
          return;
        }

        setLlamaDetected(true);
        setLlamaPathError('');
        setLlamaConfig(prev => ({ ...prev, llamaPath: resolvedPath }));
        onPathSync?.(resolvedPath);
        await loadLlamaConfig(resolvedPath);
      }
    } catch (err) {
      setLlamaDetected(false);
      setLlamaPathError(err.message || String(err));
    }
  };

  const handleSelectLlamaFolder = async () => {
    try {
      setLlamaLoading(true);
      if (window.go?.handlers?.LlmRunnerHandler?.SelectLlamaFolder) {
        const chosen = await window.go.handlers.LlmRunnerHandler.SelectLlamaFolder();
        if (chosen) {
          await verifyAndLoadLlamaFolder(chosen);
        }
      }
    } catch (err) {
      console.error('[LlmRunner] Select folder error:', err);
      setLlamaPathError(err.message || String(err));
    } finally {
      setLlamaLoading(false);
    }
  };

  const llamaDebounceRef = useRef(null);

  const handleLlamaConfigChange = (field, value) => {
    setLlamaConfig(prev => {
      const updated = {
        ...prev,
        [field]: value
      };
      if (llamaDebounceRef.current) {
        clearTimeout(llamaDebounceRef.current);
      }
      llamaDebounceRef.current = setTimeout(async () => {
        try {
          if (updated.llamaPath && window.go?.handlers?.LlmRunnerHandler?.SaveLlamaConfig) {
            await window.go.handlers.LlmRunnerHandler.SaveLlamaConfig(updated);
          }
        } catch (err) {
          console.error('[LlmRunner] Auto-save LlamaConfig error:', err);
        }
      }, 500);
      return updated;
    });
  };

  const handleSaveLlamaConfig = async (overrideCfg) => {
    const cfgToSave = overrideCfg || llamaConfig;
    if (!cfgToSave.llamaPath) return;
    try {
      if (window.go?.handlers?.LlmRunnerHandler?.SaveLlamaConfig) {
        await window.go.handlers.LlmRunnerHandler.SaveLlamaConfig(cfgToSave);
      }
    } catch (err) {
      console.error('[LlmRunner] SaveLlamaConfig error:', err);
      throw err;
    }
  };

  const handleStartLlama = async () => {
    setLlamaLoading(true);
    setLlamaActionMsg('');
    try {
      if (window.go?.handlers?.LlmRunnerHandler?.StartLlamaServer) {
        await window.go.handlers.LlmRunnerHandler.StartLlamaServer(llamaConfig);
        if (window.go?.handlers?.LlmRunnerHandler?.GetLlamaStatus) {
          const st = await window.go.handlers.LlmRunnerHandler.GetLlamaStatus();
          if (st) {
            setLlamaStatus({
              isRunning: Boolean(st.isRunning),
              pid: st.pid || 0,
              port: st.port || 8080,
              activeModel: st.activeModel || '',
              recentLogs: Array.isArray(st.recentLogs) ? st.recentLogs : [],
              error: st.error || ''
            });
          }
        }
        const port = llamaConfig.port || 8080;
        const newUrl = `http://localhost:${port}/v1/chat/completions`;
        const activeModel = llamaConfig.activeModel;
        if (onServerRunning) {
          onServerRunning({ serverUrl: newUrl, model: activeModel });
        }
        setLlamaActionMsg('llama-server running');
        setTimeout(() => setLlamaActionMsg(''), 3000);
      }
    } catch (err) {
      console.error('[LlmRunner] Start server error:', err);
      alert('Gagal menjalankan llama-server: ' + (err.message || err));
    } finally {
      setLlamaLoading(false);
    }
  };

  const handleStopLlama = async () => {
    setLlamaLoading(true);
    setLlamaActionMsg('');
    try {
      if (window.go?.handlers?.LlmRunnerHandler?.StopLlamaServer) {
        await window.go.handlers.LlmRunnerHandler.StopLlamaServer();
        setLlamaStatus(prev => ({
          ...prev,
          isRunning: false,
          pid: 0
        }));
        setLlamaActionMsg('llama-server stopped');
        setTimeout(() => setLlamaActionMsg(''), 3000);
      }
    } catch (err) {
      console.error('[LlmRunner] Stop server error:', err);
      alert('Gagal menghentikan llama-server: ' + (err.message || err));
    } finally {
      setLlamaLoading(false);
    }
  };

  const handleSelectActiveLlamaModel = async (alias) => {
    const updated = { ...llamaConfig, activeModel: alias };
    setLlamaConfig(updated);
    if (onModelChange) {
      onModelChange(alias);
    }
    try {
      await handleSaveLlamaConfig(updated);
    } catch (err) {
      console.error('[LlmRunner] Select active model error:', err);
    }
  };

  const handleAddLlamaModelPreset = async (preset) => {
    if (!preset || !preset.alias) return;
    const cleanAlias = preset.alias.trim();
    if (!cleanAlias) return;
    const exists = llamaConfig.models.some(m => m.alias.toLowerCase() === cleanAlias.toLowerCase());
    if (exists) {
      alert(`Model preset dengan alias "${cleanAlias}" sudah ada!`);
      return;
    }
    const newPreset = {
      alias: cleanAlias,
      hf: (preset.hf || '').trim(),
      model: (preset.model || '').trim()
    };
    const updatedModels = [...llamaConfig.models, newPreset];
    const updated = {
      ...llamaConfig,
      models: updatedModels,
      activeModel: llamaConfig.activeModel || cleanAlias
    };
    setLlamaConfig(updated);
    if (!llamaConfig.activeModel && onModelChange) {
      onModelChange(cleanAlias);
    }
    await handleSaveLlamaConfig(updated);
  };

  const handleDeleteLlamaModelPreset = async (alias) => {
    const remaining = llamaConfig.models.filter(m => m.alias !== alias);
    let nextActive = llamaConfig.activeModel;
    if (nextActive === alias) {
      nextActive = remaining.length > 0 ? remaining[0].alias : '';
    }
    const updated = {
      ...llamaConfig,
      models: remaining,
      activeModel: nextActive
    };
    setLlamaConfig(updated);
    if (nextActive && onModelChange) {
      onModelChange(nextActive);
    }
    await handleSaveLlamaConfig(updated);
  };

  useEffect(() => {
    if (isOpen) {
      loadLlamaConfig('');
      loadLlamaStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleLlamaStatus = (st) => {
      if (st) {
        setLlamaStatus({
          isRunning: Boolean(st.isRunning),
          pid: st.pid || 0,
          port: st.port || 8080,
          activeModel: st.activeModel || '',
          recentLogs: Array.isArray(st.recentLogs) ? st.recentLogs : [],
          error: st.error || ''
        });
      }
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('llama_status_change', handleLlamaStatus);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('llama_status_change', handleLlamaStatus);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('llama_status_change');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('llama_status_change');
      }
    };
  }, []);

  const fetchLlamaOptions = useCallback(
    () => window.go?.handlers?.LlmRunnerHandler?.GetLlamaEngineOptions(),
    []
  );
  const downloadLlamaEngine = useCallback(
    (optionId) => window.go?.handlers?.LlmRunnerHandler?.DownloadLlamaEngine(optionId),
    []
  );
  const llamaEngineInstaller = useEngineInstaller({
    engineName: 'llama',
    isOpen,
    fetchOptionsFn: fetchLlamaOptions,
    downloadFn: downloadLlamaEngine,
    onInstalled: (cfg) => {
      if (cfg) {
        setLlamaConfig(cfg);
        setLlamaDetected(true);
        setLlamaPathError('');
        if (cfg.llamaPath && onPathSync) onPathSync(cfg.llamaPath);
        if (cfg.activeModel && onModelChange) onModelChange(cfg.activeModel);
        setLlamaActionMsg('llama.cpp engine installed!');
        setTimeout(() => setLlamaActionMsg(''), 4000);
      }
    },
    onError: (msg) => setLlamaActionMsg('Engine download failed: ' + msg)
  });

  return {
    llamaConfig,
    llamaStatus,
    llamaDetected,
    llamaPathError,
    llamaLoading,
    llamaActionMsg,
    llamaEngineInstaller,
    setLlamaConfig,
    loadLlamaConfig,
    loadLlamaStatus,
    verifyAndLoadLlamaFolder,
    handleSelectLlamaFolder,
    handleLlamaConfigChange,
    handleSaveLlamaConfig,
    handleStartLlama,
    handleStopLlama,
    handleSelectActiveLlamaModel,
    handleAddLlamaModelPreset,
    handleDeleteLlamaModelPreset
  };
}

