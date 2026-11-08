import { useState, useRef, useEffect } from 'react';
import { EventsOn, EventsOff, EventsEmit } from '../../../wailsjs/runtime/runtime';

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

    let cancelNet;
    if (typeof EventsOn === 'function') {
      cancelNet = EventsOn('incoming_network_prompt', handleIncomingNetworkPrompt);
    } else if (window.runtime?.EventsOn) {
      cancelNet = window.runtime.EventsOn('incoming_network_prompt', handleIncomingNetworkPrompt);
    }

    if (typeof EventsEmit === 'function') {
      EventsEmit('frontend_network_ready');
    } else if (window.runtime?.EventsEmit) {
      window.runtime.EventsEmit('frontend_network_ready');
    }

    if (window.go?.handlers?.NetworkHandler?.FlushPendingPrompts) {
      window.go.handlers.NetworkHandler.FlushPendingPrompts().catch(() => {});
    }

    return () => {
      if (typeof cancelNet === 'function') {
        cancelNet();
      } else if (typeof EventsOff === 'function') {
        EventsOff('incoming_network_prompt');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('incoming_network_prompt');
      }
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

