import { useState, useRef, useEffect } from 'react';

export function useCharlotteLogic() {
  const [chatHistory, setChatHistory] = useState([]);
  const [inputText, setInputText] = useState("");
  const [fullText, setFullText] = useState("");
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  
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
      try {
        const { KokoroTTS } = await import("kokoro-js");
        const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8" });
        if (mounted) {
          ttsRef.current = tts;
          console.log("Kokoro-JS loaded successfully!");
        }
      } catch (e) {
        console.error("Failed to load Kokoro", e);
      }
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

  const playAudio = async (text, overrideVoice) => {
    if (!ttsRef.current || !audioCtxRef.current) return;
    try {
      const audioData = await ttsRef.current.generate(text, { voice: overrideVoice || "af_heart" });

      const audioCtx = audioCtxRef.current;
      const analyser = analyserRef.current;

      const buffer = audioCtx.createBuffer(1, audioData.audio.length, audioData.sampling_rate);
      buffer.getChannelData(0).set(audioData.audio);

      if (audioSourceRef.current) {
        audioSourceRef.current.stop();
        audioSourceRef.current.disconnect();
      }

      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.detune.value = 150;
      source.connect(analyser);
      source.start();
      audioSourceRef.current = source;
    } catch (e) {
      console.error("Audio generation failed:", e);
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
