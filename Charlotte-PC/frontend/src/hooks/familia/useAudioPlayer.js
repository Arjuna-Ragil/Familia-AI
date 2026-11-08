import { useState, useRef } from 'react';

export function useAudioPlayer() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const audioSourceRef = useRef(null);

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
    try {
      setIsSpeaking(true);
      const savedSid = localStorage.getItem('familia_tts_sid');
      const sid = savedSid !== null ? parseInt(savedSid, 10) : 0;

      let base64Wav = null;
      if (window.go?.handlers?.TtsHandler?.GenerateAudio) {
        base64Wav = await window.go.handlers.TtsHandler.GenerateAudio(text, isNaN(sid) ? 0 : sid);
      }

      if (!base64Wav) {
        console.error("[useAudioPlayer] No audio returned from backend");
        setIsSpeaking(false);
        return;
      }

      const audioCtx = audioCtxRef.current;
      const analyser = analyserRef.current;

      const response = await fetch("data:audio/wav;base64," + base64Wav);
      const arrayBuffer = await response.arrayBuffer();
      const buffer = await audioCtx.decodeAudioData(arrayBuffer);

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
        setIsSpeaking(false);
      };

      source.start();
      audioSourceRef.current = source;
    } catch (e) {
      console.error("[useAudioPlayer] Audio generation failed:", e);
      setIsSpeaking(false);
    }
  };

  const stopAudio = () => {
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
        audioSourceRef.current.disconnect();
      } catch (e) { }
      audioSourceRef.current = null;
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

