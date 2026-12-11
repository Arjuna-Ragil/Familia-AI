import { useState, useRef } from 'react';
import { decodeBase64ToArrayBuffer } from '../../utils/audioUtils';

export function useAudioPlayer() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const audioSourceRef = useRef(null);
  const playbackSeqRef = useRef(0);
  const bufferCacheRef = useRef(new Map());
  const pendingEndResolveRef = useRef(null);

  const settlePendingPlayback = (result) => {
    const resolve = pendingEndResolveRef.current;
    if (resolve) {
      pendingEndResolveRef.current = null;
      resolve(result);
    }
  };

  const clearAudioCache = () => {
    bufferCacheRef.current.clear();
  };

  const ensureAudioContext = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      analyserRef.current = audioCtxRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      analyserRef.current.connect(audioCtxRef.current.destination);
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => { });
    }
  };

  const playAudio = async (text, options = {}) => {
    const { waitForEnd = false, cache = false } = options;
    ensureAudioContext();
    if (!audioCtxRef.current) {
      return { completed: false, interrupted: false };
    }

    settlePendingPlayback({ completed: false, interrupted: true });
    const seq = ++playbackSeqRef.current;

    try {
      setIsSpeaking(true);
      const savedSid = localStorage.getItem('familia_tts_sid');
      const parsedSid = savedSid !== null ? parseInt(savedSid, 10) : 0;
      const sid = isNaN(parsedSid) ? 0 : parsedSid;
      const cacheKey = `${sid}:${text}`;

      const audioCtx = audioCtxRef.current;
      const analyser = analyserRef.current;
      let buffer = cache ? bufferCacheRef.current.get(cacheKey) : null;

      if (!buffer) {
        let base64Audio = null;
        if (window.go?.handlers?.TtsHandler?.GenerateAudio) {
          base64Audio = await window.go.handlers.TtsHandler.GenerateAudio(text, sid);
        }

        if (seq !== playbackSeqRef.current) {
          return { completed: false, interrupted: true };
        }

        if (!base64Audio) {
          console.error("[useAudioPlayer] No audio returned from backend");
          setIsSpeaking(false);
          return { completed: false, interrupted: false };
        }

        buffer = await audioCtx.decodeAudioData(decodeBase64ToArrayBuffer(base64Audio));
        if (cache) {
          bufferCacheRef.current.set(cacheKey, buffer);
        }
      }

      if (seq !== playbackSeqRef.current) {
        return { completed: false, interrupted: true };
      }

      if (audioSourceRef.current) {
        audioSourceRef.current.stop();
        audioSourceRef.current.disconnect();
      }

      const source = audioCtx.createBufferSource();
      source.buffer = buffer;

      const savedPitch = localStorage.getItem('familia_voice_pitch');
      source.detune.value = savedPitch !== null ? parseInt(savedPitch, 10) : 150;

      const gainNode = audioCtx.createGain();
      const savedVol = localStorage.getItem('familia_voice_vol');
      gainNode.gain.value = savedVol !== null ? parseFloat(savedVol) : 1.0;

      source.connect(gainNode);
      gainNode.connect(analyser);

      const endPromise = waitForEnd
        ? new Promise((resolve) => {
            pendingEndResolveRef.current = resolve;
          })
        : null;

      source.onended = () => {
        if (audioSourceRef.current === source) {
          audioSourceRef.current = null;
          setIsSpeaking(false);
        }
        if (seq === playbackSeqRef.current) {
          settlePendingPlayback({ completed: true, interrupted: false });
        }
      };

      audioSourceRef.current = source;
      source.start();

      if (endPromise) {
        return await endPromise;
      }
      return { completed: true, interrupted: false };
    } catch (e) {
      if (seq === playbackSeqRef.current) {
        console.error("[useAudioPlayer] Audio generation failed:", e);
        setIsSpeaking(false);
        settlePendingPlayback({ completed: false, interrupted: false });
      }
      return { completed: false, interrupted: seq !== playbackSeqRef.current };
    }
  };

  const stopAudio = () => {
    playbackSeqRef.current += 1;
    settlePendingPlayback({ completed: false, interrupted: true });
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
        audioSourceRef.current.disconnect();
      } catch (e) { }
      audioSourceRef.current = null;
    }
    if (window.go?.handlers?.TtsHandler?.CancelAudio) {
      window.go.handlers.TtsHandler.CancelAudio().catch(() => {});
    }
    setIsSpeaking(false);
  };

  return {
    isSpeaking,
    setIsSpeaking,
    ttsEnabled,
    setTtsEnabled,
    playAudio,
    stopAudio,
    clearAudioCache,
    ensureAudioContext,
    analyserRef,
    audioCtxRef
  };
}

