import { useState, useRef } from 'react';
import { decodeBase64ToArrayBuffer } from '../../utils/audioUtils';

export function useAudioPlayer() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const audioSourceRef = useRef(null);
  const playbackSeqRef = useRef(0);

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

  const playAudio = async (text) => {
    ensureAudioContext();
    if (!audioCtxRef.current) return;
    const seq = ++playbackSeqRef.current;
    try {
      setIsSpeaking(true);
      const savedSid = localStorage.getItem('familia_tts_sid');
      const sid = savedSid !== null ? parseInt(savedSid, 10) : 0;

      let base64Audio = null;
      if (window.go?.handlers?.TtsHandler?.GenerateAudio) {
        base64Audio = await window.go.handlers.TtsHandler.GenerateAudio(text, isNaN(sid) ? 0 : sid);
      }

      if (seq !== playbackSeqRef.current) {
        return;
      }

      if (!base64Audio) {
        console.error("[useAudioPlayer] No audio returned from backend");
        setIsSpeaking(false);
        return;
      }

      const audioCtx = audioCtxRef.current;
      const analyser = analyserRef.current;
      const buffer = await audioCtx.decodeAudioData(decodeBase64ToArrayBuffer(base64Audio));

      if (seq !== playbackSeqRef.current) {
        return;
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

      source.onended = () => {
        if (audioSourceRef.current === source) {
          audioSourceRef.current = null;
          setIsSpeaking(false);
        }
      };

      audioSourceRef.current = source;
      source.start();
    } catch (e) {
      if (seq === playbackSeqRef.current) {
        console.error("[useAudioPlayer] Audio generation failed:", e);
        setIsSpeaking(false);
      }
    }
  };

  const stopAudio = () => {
    playbackSeqRef.current += 1;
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
    ensureAudioContext,
    analyserRef,
    audioCtxRef
  };
}

