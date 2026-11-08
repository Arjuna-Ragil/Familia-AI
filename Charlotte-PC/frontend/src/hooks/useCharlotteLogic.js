import { useState, useRef, useEffect } from 'react';
import { EventsOn, EventsOff, EventsEmit } from '../../wailsjs/runtime/runtime';

export function useCharlotteLogic() {
  const [chatHistory, setChatHistory] = useState([]);
  const [inputText, setInputText] = useState("");
  const [fullText, setFullText] = useState("");
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [shouldAutoListen, setShouldAutoListen] = useState(false);
  
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedDocument, setSelectedDocument] = useState(null);
  
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [latestFile, setLatestFile] = useState(null);

  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const audioSourceRef = useRef(null);
  const pendingFileRef = useRef(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioStreamRef = useRef(null);
  const silenceAudioCtxRef = useRef(null);
  const silenceSourceRef = useRef(null);
  const silenceAnimFrameRef = useRef(null);
  const hasSpokenRef = useRef(false);
  const silenceActiveRef = useRef(false);
  const stopReasonRef = useRef('manual');

  const networkQueueRef = useRef([]);
  const [networkQueueLength, setNetworkQueueLength] = useState(0);
  const isProcessingNetworkRef = useRef(false);

  useEffect(() => {
    const handleFileCreated = (data) => {
      if (data && data.filePath) {
        setLatestFile(data);
        pendingFileRef.current = data;
      }
    };

    const handleIncomingNetworkPrompt = (data) => {
      if (data && data.prompt) {
        console.log("[Network] Incoming agent prompt queued:", data);
        networkQueueRef.current.push(data);
        setNetworkQueueLength(networkQueueRef.current.length);
      }
    };

    let cancelFile;
    let cancelNet;
    if (typeof EventsOn === 'function') {
      cancelFile = EventsOn('file_created', handleFileCreated);
      cancelNet = EventsOn('incoming_network_prompt', handleIncomingNetworkPrompt);
    } else if (window.runtime?.EventsOn) {
      cancelFile = window.runtime.EventsOn('file_created', handleFileCreated);
      cancelNet = window.runtime.EventsOn('incoming_network_prompt', handleIncomingNetworkPrompt);
    }

    // Beri tahu backend Go bahwa listener frontend sudah siap menerima antrean inbox
    if (typeof EventsEmit === 'function') {
      EventsEmit('frontend_network_ready');
    } else if (window.runtime?.EventsEmit) {
      window.runtime.EventsEmit('frontend_network_ready');
    }
    if (window.go?.handlers?.NetworkHandler?.FlushPendingPrompts) {
      window.go.handlers.NetworkHandler.FlushPendingPrompts().catch(() => {});
    }

    return () => {
      if (typeof cancelFile === 'function') {
        cancelFile();
      } else if (typeof EventsOff === 'function') {
        EventsOff('file_created');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('file_created');
      }

      if (typeof cancelNet === 'function') {
        cancelNet();
      } else if (typeof EventsOff === 'function') {
        EventsOff('incoming_network_prompt');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('incoming_network_prompt');
      }
    };
  }, []);

  const isRecordingRef = useRef(false);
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
      // If a single word makes up > 60% of an utterance with >= 4 words
      if (maxCount / words.length > 0.6 && maxCount >= 3) {
        console.warn(`[STT] Hallucination loop detected for '${dominantWord}' (${maxCount}/${words.length})`);
        if (words.length - maxCount <= 2) {
          return "";
        }
      }
    }

    cleaned = cleaned.replace(/\b(\S+)(?:\s+\1\b){2,}/gi, '$1');
    if (/([a-zA-Z]{2,4})\1{4,}/i.test(cleaned)) {
      console.warn("[STT] Syllable loop detected:", cleaned);
      cleaned = cleaned.replace(/([a-zA-Z]{2,4})\1{4,}/gi, '$1');
      if (cleaned.length <= 4) return "";
    }

    if (cleaned.length < 2) return "";

    return cleaned.trim();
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
            console.log(`[STT Mic] RMS: ${rms.toFixed(4)} | Thresh: ${speechThreshold.toFixed(4)} | Spoken: ${hasSpokenRef.current} | Silent: ${((Date.now() - lastSoundTime)/1000).toFixed(1)}s`);
            lastLogTime = elapsed;
          }

          if (rms > speechThreshold) {
            hasSpokenRef.current = true;
            lastSoundTime = Date.now();
          } else {
            const silenceDuration = Date.now() - lastSoundTime;
            if (hasSpokenRef.current && silenceDuration > 1400) {
              console.log(`[STT Mic] Speech ended, auto-stopping (silence: ${silenceDuration}ms).`);
              stopRecording('speech_ended');
              return;
            }

            if (!hasSpokenRef.current && silenceDuration > 2000) {
              console.log("[STT Mic] Silence timeout (2s), auto-stopping.");
              stopRecording('silence_timeout');
              return;
            }
          }
        }

        if (elapsed > 30000) {
          console.log("[STT Mic] Max duration (30s) reached, auto-stopping.");
          stopRecording('max_duration');
          return;
        }

        silenceAnimFrameRef.current = requestAnimationFrame(checkSilence);
      };

      silenceAnimFrameRef.current = requestAnimationFrame(checkSilence);
    } catch (e) {
      console.warn("Silence detection init error:", e);
    }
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

  const startRecording = async () => {
    if (isRecordingRef.current) return;
    isRecordingRef.current = true;
    silenceActiveRef.current = true;
    setIsRecording(true);
    setInputText("");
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
        console.log(`[STT Mic] Stopped. Reason: ${reason}, hasSpoken: ${hasSpokenRef.current}, blobSize: ${audioBlob.size}`);

        if (reason === 'silence_timeout' && !hasSpokenRef.current) {
          console.log("[STT Mic] No speech detected, skipping transcription.");
          setInputText("");
          return;
        }

        if (audioBlob.size > 1500) {
          try {
            setInputText("Transcribing...");
            const reader = new FileReader();
            reader.onloadend = async () => {
              const base64Audio = reader.result.split(',')[1];
              try {
                const rawTranscript = await window.go.handlers.SttHandler.TranscribeAudio(base64Audio);
                console.log("[STT] Raw transcript:", rawTranscript);
                const transcript = cleanTranscript(rawTranscript);
                console.log("[STT] Cleaned transcript:", transcript);
                if (transcript && transcript.length > 1) {
                  setInputText(transcript);
                  sendMessage(transcript);
                } else {
                  console.log("[STT] Transcript empty or filtered, ignoring.");
                  setInputText("");
                }
              } catch (err) {
                console.error("Transcribe failed:", err);
                setInputText("");
              }
            };
            reader.readAsDataURL(audioBlob);
          } catch (err) {
            console.error("Audio processing error:", err);
            setInputText("");
          }
        } else {
          setInputText("");
        }
      };

      mediaRecorder.start(250);
    } catch (err) {
      console.error("Failed to start MediaRecorder:", err);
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
        console.warn("Error stopping MediaRecorder:", e);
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

  const ensureAudioContext = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext)();
      analyserRef.current = audioCtxRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      analyserRef.current.connect(audioCtxRef.current.destination);
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
  };

  const playAudio = async (text) => {
    ensureAudioContext();
    if (!audioCtxRef.current) return;
    try {
      setIsSpeaking(true);
      const savedSid = localStorage.getItem('charlotte_tts_sid');
      const sid = savedSid !== null ? parseInt(savedSid, 10) : 0;
      const base64Wav = await window.go.handlers.TtsHandler.GenerateAudio(text, isNaN(sid) ? 0 : sid);
      if (!base64Wav) {
        console.error("No audio returned from backend");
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

      const savedPitch = localStorage.getItem('charlotte_voice_pitch');
      source.detune.value = savedPitch !== null ? parseInt(savedPitch, 10) : 150;

      const gainNode = audioCtx.createGain();
      const savedVol = localStorage.getItem('charlotte_voice_vol');
      gainNode.gain.value = savedVol !== null ? parseFloat(savedVol) : 1.0;

      source.connect(gainNode);
      gainNode.connect(analyser);
      
      source.onended = () => {
        setIsSpeaking(false);
      };

      source.start();
      audioSourceRef.current = source;
    } catch (e) {
      console.error("Audio generation failed:", e);
      setIsSpeaking(false);
    }
  };

  useEffect(() => {
    if (isTyping && displayedText.length < fullText.length) {
      const timeoutId = setTimeout(() => {
        setDisplayedText(fullText.slice(0, displayedText.length + 1));
      }, 35);
      return () => clearTimeout(timeoutId);
    } else if (isTyping && displayedText.length === fullText.length) {
      setIsTyping(false);
    }
  }, [displayedText, isTyping, fullText]);

  useEffect(() => {
    if (!isTyping && displayedText && !isLoading) {
      const clearTimer = setTimeout(() => {
        setDisplayedText("");
      }, 60000);
      return () => clearTimeout(clearTimer);
    }
  }, [isTyping, displayedText, isLoading]);

  const sendMessage = async (text) => {
    if (!text.trim() || isLoading) return;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext)();
      analyserRef.current = audioCtxRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      analyserRef.current.connect(audioCtxRef.current.destination);
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }

    const imageToSend = selectedImage || "";
    setSelectedImage(null);

    const docToSend = selectedDocument;
    setSelectedDocument(null);

    const docBase64 = docToSend?.base64 || "";
    const docName = docToSend?.name || "";

    setChatHistory(prev => [...prev, { 
      role: 'user', 
      content: text,
      document: docToSend ? { name: docToSend.name, size: docToSend.size } : null 
    }]);
    setIsLoading(true);
    setInputText("");
    setFullText("");
    setDisplayedText("");

    try {
      const wailsHistory = chatHistory.map(msg => ({ 
        role: msg.role === 'charlotte' ? 'assistant' : 'user', 
        content: msg.content 
      }));

      const reply = await window.go.handlers.ChatHandler.FetchLLM(text, imageToSend, docBase64, docName, wailsHistory);

      if (reply) {
        const fileAttached = pendingFileRef.current;
        pendingFileRef.current = null;

        setChatHistory(prev => [...prev, { 
          role: 'charlotte', 
          content: reply, 
          file: fileAttached 
        }]);
        if (ttsEnabled) {
          await playAudio(reply);
        }
        setFullText(reply);
        setIsTyping(true);
        setShouldAutoListen(true);
      } else {
        setFullText("Received empty response from backend");
        setIsTyping(true);
      }

    } catch (e) {
      console.error(e);
      setFullText("Connection failed: " + (e.message || e));
      setIsTyping(true);
    } finally {
      setIsLoading(false);
    }
  };

  const processIncomingNetworkPrompt = async (item) => {
    if (!item || !item.prompt || isLoading || isProcessingNetworkRef.current) return;

    isProcessingNetworkRef.current = true;
    ensureAudioContext();

    const displayLabel = item.displayLabel || item.prompt;

    setChatHistory(prev => [...prev, {
      role: 'user',
      content: displayLabel
    }]);
    setIsLoading(true);
    setFullText("");
    setDisplayedText("");

    try {
      const wailsHistory = chatHistory.map(msg => ({
        role: msg.role === 'charlotte' ? 'assistant' : 'user',
        content: msg.content
      }));

      const reply = await window.go.handlers.ChatHandler.FetchLLM(item.prompt, "", "", "", wailsHistory);

      if (reply) {
        const fileAttached = pendingFileRef.current;
        pendingFileRef.current = null;

        setChatHistory(prev => [...prev, {
          role: 'charlotte',
          content: reply,
          file: fileAttached
        }]);
        if (ttsEnabled) {
          await playAudio(reply);
        }
        setFullText(reply);
        setIsTyping(true);
      } else {
        setFullText("Received empty response from backend");
        setIsTyping(true);
      }
    } catch (e) {
      console.error("[Network] Failed processing incoming agent prompt:", e);
      setFullText("Connection failed: " + (e.message || e));
      setIsTyping(true);
    } finally {
      setIsLoading(false);
      isProcessingNetworkRef.current = false;
    }
  };

  useEffect(() => {
    if (
      networkQueueLength > 0 &&
      !isLoading &&
      !isTyping &&
      !isSpeaking &&
      !isRecording &&
      !isProcessingNetworkRef.current
    ) {
      const timer = setTimeout(() => {
        if (
          networkQueueRef.current.length > 0 &&
          !isLoading &&
          !isTyping &&
          !isSpeaking &&
          !isRecording &&
          !isProcessingNetworkRef.current
        ) {
          const nextItem = networkQueueRef.current.shift();
          setNetworkQueueLength(networkQueueRef.current.length);
          processIncomingNetworkPrompt(nextItem);
        }
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [networkQueueLength, isLoading, isTyping, isSpeaking, isRecording]);

  useEffect(() => {
    if (shouldAutoListen && !isTyping && !isSpeaking && !isLoading && networkQueueLength === 0) {
      setShouldAutoListen(false);
      if (!isRecording) {
        startRecording();
      }
    }
  }, [shouldAutoListen, isTyping, isSpeaking, isLoading, isRecording, networkQueueLength]);

  const openFile = async (filePath) => {
    try {
      if (window.go?.main?.App?.OpenFile) {
        await window.go.main.App.OpenFile(filePath);
      }
    } catch (err) {
      console.error("Failed to open file:", err);
    }
  };

  const openFolder = async (filePath) => {
    try {
      if (window.go?.main?.App?.OpenFolder) {
        await window.go.main.App.OpenFolder(filePath);
      }
    } catch (err) {
      console.error("Failed to open folder:", err);
    }
  };

  return {
    state: {
      inputText,
      displayedText,
      isTyping,
      isLoading,
      ttsEnabled,
      chatHistory,
      isRecording,
      selectedImage,
      selectedDocument,
      latestFile
    },
    actions: {
      setInputText,
      setTtsEnabled,
      sendMessage,
      playAudio,
      startRecording,
      stopRecording,
      toggleRecording,
      setSelectedImage,
      setSelectedDocument,
      openFile,
      openFolder,
      clearLatestFile: () => setLatestFile(null)
    },
    refs: {
      analyserRef
    }
  };
}
