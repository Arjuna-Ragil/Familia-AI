import { useState, useRef, useEffect } from 'react';
import { onWailsEvent, emitWailsEvent } from '../../utils/wails';

export function useNetworkQueue({ onProcessItem, canProcess = false } = {}) {
  const networkQueueRef = useRef([]);
  const [networkQueueLength, setNetworkQueueLength] = useState(0);
  const isProcessingNetworkRef = useRef(false);

  useEffect(() => {
    const handleIncomingNetworkPrompt = (data) => {
      if (data && data.prompt) {
        console.log("[useNetworkQueue] Incoming agent prompt queued:", data);
        networkQueueRef.current.push(data);
        setNetworkQueueLength(networkQueueRef.current.length);
      }
    };

    const cancelNet = onWailsEvent('incoming_network_prompt', handleIncomingNetworkPrompt);
    emitWailsEvent('frontend_network_ready');

    if (window.go?.handlers?.NetworkHandler?.FlushPendingPrompts) {
      window.go.handlers.NetworkHandler.FlushPendingPrompts().catch(() => {});
    }

    return () => {
      if (typeof cancelNet === 'function') cancelNet();
    };
  }, []);

  useEffect(() => {
    if (
      networkQueueLength > 0 &&
      canProcess &&
      !isProcessingNetworkRef.current
    ) {
      const timer = setTimeout(() => {
        if (
          networkQueueRef.current.length > 0 &&
          canProcess &&
          !isProcessingNetworkRef.current
        ) {
          const nextItem = networkQueueRef.current.shift();
          setNetworkQueueLength(networkQueueRef.current.length);
          if (onProcessItem) {
            onProcessItem(nextItem);
          }
        }
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [networkQueueLength, canProcess]);

  return {
    networkQueueRef,
    networkQueueLength,
    isProcessingNetworkRef
  };
}

