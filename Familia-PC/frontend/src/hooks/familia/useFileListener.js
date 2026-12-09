import { useState, useRef, useEffect } from 'react';
import { onWailsEvent } from '../../utils/wails';

export function useFileListener() {
  const [latestFile, setLatestFile] = useState(null);
  const pendingFileRef = useRef(null);

  useEffect(() => {
    const handleFileCreated = (data) => {
      if (data && data.filePath) {
        setLatestFile(data);
        pendingFileRef.current = data;
      }
    };

    const cancelFile = onWailsEvent('file_created', handleFileCreated);
    return () => {
      if (typeof cancelFile === 'function') cancelFile();
    };
  }, []);

  const openFile = async (filePath) => {
    try {
      if (window.go?.main?.App?.OpenFile) {
        await window.go.main.App.OpenFile(filePath);
      }
    } catch (err) {
      console.error("[useFileListener] Failed to open file:", err);
    }
  };

  const openFolder = async (filePath) => {
    try {
      if (window.go?.main?.App?.OpenFolder) {
        await window.go.main.App.OpenFolder(filePath);
      }
    } catch (err) {
      console.error("[useFileListener] Failed to open folder:", err);
    }
  };

  return {
    latestFile,
    setLatestFile,
    pendingFileRef,
    openFile,
    openFolder,
    clearLatestFile: () => setLatestFile(null)
  };
}

