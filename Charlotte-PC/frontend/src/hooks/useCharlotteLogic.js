import { useState, useRef, useEffect } from 'react';

export function useCharlotteLogic() {
  const [chatHistory, setChatHistory] = useState([]);
  const [inputText, setInputText] = useState("");
  const [fullText, setFullText] = useState("");
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [debugMode, setDebugMode] = useState(false);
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
          console.log("Kokoro-JS loaded!");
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
    if (!ttsRef.current) return;
    try {
      const audioData = await ttsRef.current.generate(text, { voice: overrideVoice || "af_heart" });

      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
        analyserRef.current = audioCtxRef.current.createAnalyser();
        analyserRef.current.fftSize = 256;
        analyserRef.current.connect(audioCtxRef.current.destination);
      }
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

    setChatHistory(prev => [...prev, { role: 'user', content: text }]);
    setIsLoading(true);
    setFullText("");
    setDisplayedText("");

    try {
      const res = await fetch("http://localhost:8080/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemma-4-E4B",
          messages: [
            { role: "system", content: `
                You are Charlotte. I am Juna. I will sometimes ask something, but don't respond too informational, keep your answers conversational. 
                Don't be too rigid. You are caring, kinda shy, but still wanna open up. you slightly like me.
                Max character is 200 and Do NOT use emojis, asterisks, or special formatting for each respond. 
              ` },
            ...chatHistory.map(msg => ({ role: msg.role === 'charlotte' ? 'assistant' : 'user', content: msg.content })),
            { role: "user", content: text }
          ]
        })
      });
      const data = await res.json();

      if (data.error) {
        setFullText("LLM Error: " + (data.error.message || JSON.stringify(data.error)));
      } else if (data.choices && data.choices.length > 0) {
        const reply = data.choices[0].message?.content || "...";
        setFullText(reply);
        setChatHistory(prev => [...prev, { role: 'charlotte', content: reply }]);
        if (ttsEnabled) {
          playAudio(reply);
        }
      } else {
        setFullText("Unexpected response: " + JSON.stringify(data));
      }

      setIsTyping(true);
    } catch (e) {
      console.error(e);
      setFullText("Connection failed: " + e.message);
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
      debugMode,
      chatHistory,
      isRecording
    },
    actions: {
      setInputText,
      setTtsEnabled,
      setDebugMode,
      sendMessage,
      playAudio,
      toggleRecording
    },
    refs: {
      analyserRef
    }
  };
}
