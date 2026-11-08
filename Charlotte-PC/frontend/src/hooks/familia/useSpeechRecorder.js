import { useState, useRef, useEffect } from 'react';

export function useSpeechRecorder({ onTranscribed, onStatusChange } = {}) {
  const [isRecording, setIsRecording] = useState(false);

  const isRecordingRef = useRef(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioStreamRef = useRef(null);

  const silenceAudioCtxRef = useRef(null);
  const silenceSourceRef = useRef(null);
  const silenceAnimFrameRef = useRef(null);
  const hasSpokenRef = useRef(false);
  const silenceActiveRef = useRef(false);
  const stopReasonRef = useRef('manual');

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  const cleanTranscript = (text) => {
    if (!text) return "";
    let cleaned = text.trim();

    const words = cleaned.split(/\s+/);
    if (words.length >= 4) {
      const freq = {};
      let maxCount = 0;
      let dominantWord = "";
      for (const w of words) {
        const lower = w.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!lower) continue;
        freq[lower] = (freq[lower] || 0) + 1;
        if (freq[lower] > maxCount) {
          maxCount = freq[lower];
          dominantWord = lower;
        }
      }
      if (maxCount / words.length > 0.6 && maxCount >= 3) {
        console.warn(`[useSpeechRecorder] Hallucination loop detected for '${dominantWord}' (${maxCount}/${words.length})`);
        if (words.length - maxCount <= 2) {
          return "";
        }
      }
    }

    cleaned = cleaned.replace(/\b(\S+)(?:\s+\1\b){2,}/gi, '$1');
    if (/([a-zA-Z]{2,4})\1{4,}/i.test(cleaned)) {
      console.warn("[useSpeechRecorder] Syllable loop detected:", cleaned);
      cleaned = cleaned.replace(/([a-zA-Z]{2,4})\1{4,}/gi, '$1');
      if (cleaned.length <= 4) return "";
    }

    if (cleaned.length < 2) return "";
    return cleaned.trim();
  };

  const stopSilenceDetection = () => {
    silenceActiveRef.current = false;
    if (silenceAnimFrameRef.current) {
      cancelAnimationFrame(silenceAnimFrameRef.current);
      silenceAnimFrameRef.current = null;
    }
    if (silenceSourceRef.current) {
      try {
        silenceSourceRef.current.disconnect();
      } catch (e) {}
      silenceSourceRef.current = null;
    }
    if (silenceAudioCtxRef.current && silenceAudioCtxRef.current.state !== 'closed') {
      try {
        silenceAudioCtxRef.current.close().catch(() => {});
      } catch (e) {}
      silenceAudioCtxRef.current = null;
    }
  };

  const startSilenceDetection = (stream) => {
    stopSilenceDetection();
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(e => console.warn("Failed to resume silence AudioContext:", e));
      }
      silenceAudioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      silenceSourceRef.current = source;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.2;
      source.connect(analyser);

      silenceActiveRef.current = true;

      const timeData = new Uint8Array(analyser.fftSize);
      let lastSoundTime = Date.now();
      const startTime = Date.now();
      let noiseFloorRms = 0.01;
      let lastLogTime = 0;

      const checkSilence = () => {
        if (!silenceActiveRef.current) return;

        analyser.getByteTimeDomainData(timeData);

        let sumSquares = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sumSquares += norm * norm;
        }
        const rms = Math.sqrt(sumSquares / timeData.length);
        const elapsed = Date.now() - startTime;

        if (elapsed < 350) {
          noiseFloorRms = Math.min(0.025, Math.max(noiseFloorRms, rms));
          lastSoundTime = Date.now();
        } else {
          const speechThreshold = Math.max(0.025, noiseFloorRms * 2.0);

          if (elapsed - lastLogTime > 1000) {
            lastLogTime = elapsed;
          }

          if (rms > speechThreshold) {
            hasSpokenRef.current = true;
            lastSoundTime = Date.now();
          } else {
            const silenceDuration = Date.now() - lastSoundTime;
            if (hasSpokenRef.current && silenceDuration > 1400) {
              console.log(`[useSpeechRecorder] Speech ended, auto-stopping (silence: ${silenceDuration}ms).`);
              stopRecording('speech_ended');
              return;
            }

            if (!hasSpokenRef.current && silenceDuration > 2000) {
              console.log("[useSpeechRecorder] Silence timeout (2s), auto-stopping.");
              stopRecording('silence_timeout');
              return;
            }
          }
        }

        if (elapsed > 30000) {
          console.log("[useSpeechRecorder] Max duration (30s) reached, auto-stopping.");
          stopRecording('max_duration');
          return;
        }

        silenceAnimFrameRef.current = requestAnimationFrame(checkSilence);
      };

      silenceAnimFrameRef.current = requestAnimationFrame(checkSilence);
    } catch (e) {
      console.warn("[useSpeechRecorder] Silence detection init error:", e);
    }
  };

  const startRecording = async () => {
    if (isRecordingRef.current) return;
    isRecordingRef.current = true;
    silenceActiveRef.current = true;
    setIsRecording(true);
    audioChunksRef.current = [];
    hasSpokenRef.current = false;
    stopReasonRef.current = 'manual';

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      audioStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
        ? 'audio/webm;codecs=opus' 
        : 'audio/webm';

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstart = () => {
        isRecordingRef.current = true;
        setIsRecording(true);
        startSilenceDetection(stream);
      };

      mediaRecorder.onstop = async () => {
        isRecordingRef.current = false;
        setIsRecording(false);
        stopSilenceDetection();

        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];

        if (audioStreamRef.current) {
          audioStreamRef.current.getTracks().forEach(track => track.stop());
          audioStreamRef.current = null;
        }

        const reason = stopReasonRef.current;
        console.log(`[useSpeechRecorder] Stopped. Reason: ${reason}, hasSpoken: ${hasSpokenRef.current}, blobSize: ${audioBlob.size}`);

        if (reason === 'silence_timeout' && !hasSpokenRef.current) {
          console.log("[useSpeechRecorder] No speech detected, skipping transcription.");
          if (onStatusChange) onStatusChange("");
          return;
        }

        if (audioBlob.size > 1500) {
          try {
            if (onStatusChange) onStatusChange("Transcribing...");
            const reader = new FileReader();
            reader.onloadend = async () => {
              const base64Audio = reader.result.split(',')[1];
              try {
                if (window.go?.handlers?.SttHandler?.TranscribeAudio) {
                  const rawTranscript = await window.go.handlers.SttHandler.TranscribeAudio(base64Audio);
                  const transcript = cleanTranscript(rawTranscript);
                  if (transcript && transcript.length > 1) {
                    if (onTranscribed) onTranscribed(transcript);
                  } else {
                    if (onStatusChange) onStatusChange("");
                  }
                }
              } catch (err) {
                console.error("[useSpeechRecorder] Transcribe failed:", err);
                if (onStatusChange) onStatusChange("");
              }
            };
            reader.readAsDataURL(audioBlob);
          } catch (err) {
            console.error("[useSpeechRecorder] Audio processing error:", err);
            if (onStatusChange) onStatusChange("");
          }
        } else {
          if (onStatusChange) onStatusChange("");
        }
      };

      mediaRecorder.start(250);
    } catch (err) {
      console.error("[useSpeechRecorder] Failed to start MediaRecorder:", err);
      isRecordingRef.current = false;
      silenceActiveRef.current = false;
      setIsRecording(false);
    }
  };

  const stopRecording = (reason = 'manual') => {
    if (!isRecordingRef.current && !silenceActiveRef.current) return;
    stopReasonRef.current = reason;
    isRecordingRef.current = false;
    silenceActiveRef.current = false;
    setIsRecording(false);
    stopSilenceDetection();

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        console.warn("[useSpeechRecorder] Error stopping MediaRecorder:", e);
      }
    }
  };

  const toggleRecording = () => {
    if (isRecordingRef.current) {
      stopRecording('manual');
    } else {
      startRecording();
    }
  };

  return {
    isRecording,
    startRecording,
    stopRecording,
    toggleRecording
  };
}

