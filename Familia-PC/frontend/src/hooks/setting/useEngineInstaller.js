import { useState, useEffect, useCallback, useRef } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';

export function useEngineInstaller({
  engineName,
  isOpen,
  fetchOptionsFn,
  downloadFn,
  onInstalled,
  onError
}) {
  const [engineOptions, setEngineOptions] = useState([]);
  const [engineOptionsLoading, setEngineOptionsLoading] = useState(false);
  const [engineOptionsError, setEngineOptionsError] = useState('');
  const [selectedEngineOptionId, setSelectedEngineOptionId] = useState('');
  const [engineDownloading, setEngineDownloading] = useState(false);
  const [engineProgress, setEngineProgress] = useState({
    stage: '',
    progress: 0,
    message: ''
  });

  const loadedOnceRef = useRef(false);

  const loadEngineOptions = useCallback(async (force = false) => {
    if (!fetchOptionsFn || (loadedOnceRef.current && !force)) {
      return;
    }
    setEngineOptionsLoading(true);
    setEngineOptionsError('');
    try {
      const opts = await fetchOptionsFn();
      const list = Array.isArray(opts) ? opts : [];
      setEngineOptions(list);
      loadedOnceRef.current = true;
      if (list.length > 0) {
        const rec = list.find((o) => o.recommended) || list[0];
        setSelectedEngineOptionId((prev) =>
          list.some((o) => o.id === prev) ? prev : rec.id
        );
      }
    } catch (e) {
      setEngineOptionsError(e?.message || String(e));
    } finally {
      setEngineOptionsLoading(false);
    }
  }, [fetchOptionsFn]);

  useEffect(() => {
    if (isOpen) {
      loadEngineOptions(false);
    }
  }, [isOpen, loadEngineOptions]);

  useEffect(() => {
    const handleProgress = (ev) => {
      if (!ev || ev.engine !== engineName) return;
      setEngineProgress({
        stage: ev.stage || '',
        progress: typeof ev.progress === 'number' ? ev.progress : 0,
        message: ev.message || ''
      });
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('engine_download_progress', handleProgress);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('engine_download_progress', handleProgress);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('engine_download_progress');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('engine_download_progress');
      }
    };
  }, [engineName]);

  const handleDownloadEngine = useCallback(async (optionIdOverride) => {
    if (!downloadFn) return null;
    const optionId = optionIdOverride || selectedEngineOptionId;
    if (!optionId) {
      await loadEngineOptions(true);
      return null;
    }

    setEngineDownloading(true);
    setEngineProgress({ stage: 'downloading', progress: 0, message: 'Starting download...' });
    try {
      const result = await downloadFn(optionId);
      setEngineProgress({ stage: 'done', progress: 100, message: 'Engine installed & verified' });
      if (onInstalled) {
        onInstalled(result);
      }
      return result;
    } catch (e) {
      const msg = e?.message || String(e);
      setEngineProgress({ stage: 'error', progress: 0, message: msg });
      if (onError) {
        onError(msg);
      }
      return null;
    } finally {
      setEngineDownloading(false);
    }
  }, [downloadFn, selectedEngineOptionId, loadEngineOptions, onInstalled, onError]);

  return {
    engineOptions,
    engineOptionsLoading,
    engineOptionsError,
    selectedEngineOptionId,
    setSelectedEngineOptionId,
    engineDownloading,
    engineProgress,
    loadEngineOptions,
    handleDownloadEngine
  };
}
