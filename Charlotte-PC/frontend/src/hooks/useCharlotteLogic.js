import { useState, useRef, useEffect } from 'react';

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
  
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isRecording, setIsRecording] = useState(false);

  const ttsRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const audioSourceRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const initTTS = async () => {
      console.log("Using backend TTS via sherpa-onnx...");
    };
    initTTS();

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      let silenceTimer;

      recognition.onstart = () => setIsRecording(true);
      recognition.onerror = (e) => {
        console.error("Speech recognition error", e.error);
        setIsRecording(false);
      };
      recognition.onend = () => {
        clearTimeout(silenceTimer);
        setIsRecording(false);
      };
      
      recognition.onresult = (event) => {
        let fullTranscript = '';
        for (let i = 0; i < event.results.length; ++i) {
          fullTranscript += event.results[i][0].transcript;
        }
        setInputText(fullTranscript);

        clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => {
          recognition.stop();
        }, 2500);
      };

      recognitionRef.current = recognition;
    }

    return () => { mounted = false; };
  }, []);

  const wasRecording = useRef(false);
  useEffect(() => {
    if (wasRecording.current && !isRecording && inputText.trim()) {
      sendMessage(inputText);
    }
    wasRecording.current = isRecording;
  }, [isRecording]);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
    } else {
      setInputText("");
      recognitionRef.current?.start();
    }
  };

  const playAudio = async (text) => {
    if (!audioCtxRef.current) return;
    try {
      setIsSpeaking(true);
      const base64Wav = await window.go.handlers.TtsHandler.GenerateAudio(text);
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
      source.detune.value = 150;
      source.connect(analyser);
      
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

    setChatHistory(prev => [...prev, { role: 'user', content: text }]);
    setIsLoading(true);
    setInputText("");
    setFullText("");
    setDisplayedText("");

    const imageToSend = selectedImage || "";
    setSelectedImage(null);

    try {
      const wailsHistory = chatHistory.map(msg => ({ 
        role: msg.role === 'charlotte' ? 'assistant' : 'user', 
        content: msg.content 
      }));

      const reply = await window.go.handlers.ChatHandler.FetchLLM(text, imageToSend, wailsHistory);

      if (reply) {
        setChatHistory(prev => [...prev, { role: 'charlotte', content: reply }]);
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

  useEffect(() => {
    if (shouldAutoListen && !isTyping && !isSpeaking && !isLoading) {
      setShouldAutoListen(false);
      if (!isRecording) {
        try {
          recognitionRef.current?.start();
        } catch (e) {
          console.error("Auto-listen failed to start:", e);
        }
      }
    }
  }, [shouldAutoListen, isTyping, isSpeaking, isLoading, isRecording]);

  return {
    state: {
      inputText,
      displayedText,
      isTyping,
      isLoading,
      ttsEnabled,
      chatHistory,
      isRecording,
      selectedImage
    },
    actions: {
      setInputText,
      setTtsEnabled,
      sendMessage,
      playAudio,
      toggleRecording,
      setSelectedImage
    },
    refs: {
      analyserRef
    }
  };
}
