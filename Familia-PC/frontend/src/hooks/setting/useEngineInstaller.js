import { useState, useEffect, useCallback, useRef } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';

export function useEngineInstaller({
  engineName,
  isOpen,
  fetchSetupFn,
  downloadFn,
  onInstalled,
  onError
}) {
  const [setupInfo, setSetupInfo] = useState({
    mode: '',
    releasesUrl: '',
    hint: '',
    steps: [],
    options: []
  });
  const [selectedEngineOptionId, setSelectedEngineOptionId] = useState('');
  const [engineDownloading, setEngineDownloading] = useState(false);
  const [engineProgress, setEngineProgress] = useState({
    stage: '',
    progress: 0,
    message: ''
  });

  const loadedOnceRef = useRef(false);

  const loadSetup = useCallback(async (force = false) => {
    if (!fetchSetupFn || (loadedOnceRef.current && !force)) {
      return;
    }
    try {
      const info = await fetchSetupFn();
      if (!info) return;
      const list = Array.isArray(info.options) ? info.options : [];
      setSetupInfo({
        mode: info.mode || '',
        releasesUrl: info.releasesUrl || '',
        hint: info.hint || '',
        steps: Array.isArray(info.steps) ? info.steps : [],
        options: list
      });
      loadedOnceRef.current = true;
      if (list.length > 0) {
        const rec = list.find((o) => o.recommended) || list[0];
        setSelectedEngineOptionId((prev) =>
          list.some((o) => o.id === prev) ? prev : rec.id
        );
      }
    } catch {
      // Ignore transient setup fetch errors; UI falls back to Browse.
    }
  }, [fetchSetupFn]);

  useEffect(() => {
    if (isOpen) {
      loadSetup(false);
    }
  }, [isOpen, loadSetup]);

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
    const optionId = optionIdOverride || selectedEngineOptionId || setupInfo.options?.[0]?.id || '';
    if (!optionId) {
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
  }, [downloadFn, selectedEngineOptionId, setupInfo.options, onInstalled, onError]);

  return {
    mode: setupInfo.mode,
    releasesUrl: setupInfo.releasesUrl,
    hint: setupInfo.hint,
    steps: setupInfo.steps,
    engineOptions: setupInfo.options,
    selectedEngineOptionId,
    setSelectedEngineOptionId,
    engineDownloading,
    engineProgress,
    handleDownloadEngine
  };
}
