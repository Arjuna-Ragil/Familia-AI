import { useState, useEffect, useRef } from 'react';
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime';
import { useAudioPlayer } from './useAudioPlayer';
import { useTypewriter } from './useTypewriter';
import { useSpeechRecorder } from './useSpeechRecorder';
import { useFileListener } from './useFileListener';
import { useNetworkQueue } from './useNetworkQueue';

export function useFamiliaLogic() {
  const [chatHistory, setChatHistory] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [shouldAutoListen, setShouldAutoListen] = useState(false);

  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedDocument, setSelectedDocument] = useState(null);

  // Sub-hooks
  const audio = useAudioPlayer();
  const typewriter = useTypewriter({ isLoading });
  const fileListener = useFileListener();

  const recorder = useSpeechRecorder({
    onTranscribed: (transcript) => {
      setInputText(transcript);
      sendMessage(transcript);
    },
    onStatusChange: (status) => {
      setInputText(status);
    }
  });

  const buildWailsHistory = (history) => history.map(msg => ({
    role: msg.role === 'familia' ? 'assistant' : 'user',
    content: msg.llmContent || msg.content
  }));

  const activeTurnRef = useRef(0);
  const activeAssistantMsgIdRef = useRef(null);

  const sendMessage = async (text) => {
    if (!text || !text.trim() || isLoading) return;

    audio.ensureAudioContext();

    const imageToSend = selectedImage || "";
    setSelectedImage(null);

    const docToSend = selectedDocument;
    setSelectedDocument(null);

    const docBase64 = docToSend?.base64 || "";
    const docName = docToSend?.name || "";
    const turnId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const turnSeq = ++activeTurnRef.current;
    activeAssistantMsgIdRef.current = null;

    setChatHistory(prev => [...prev, {
      id: turnId,
      role: 'user',
      content: text,
      timestamp: Date.now(),
      document: docToSend ? { name: docToSend.name, size: docToSend.size } : null
    }]);

    setIsLoading(true);
    setInputText("");
    typewriter.clearText();

    try {
      const wailsHistory = buildWailsHistory(chatHistory);
      const res = await window.go.handlers.ChatHandler.FetchLLM(text, imageToSend, docBase64, docName, wailsHistory);
      if (turnSeq !== activeTurnRef.current) return;

      const reply = typeof res === 'string' ? res : res?.reply;

      if (res && typeof res === 'object') {
        if (res.llmUserContent) {
          setChatHistory(prev => prev.map(m =>
            m.id === turnId ? { ...m, llmContent: res.llmUserContent } : m
          ));
        }
        if (res.usage) {
          console.debug('[Chat Usage]', res.usage);
        }
      }

      if (reply) {
        const fileAttached = fileListener.pendingFileRef.current;
        fileListener.pendingFileRef.current = null;

        const assistantMsgId = `${turnId}-reply`;
        activeAssistantMsgIdRef.current = assistantMsgId;

        setChatHistory(prev => [...prev, {
          id: assistantMsgId,
          role: 'familia',
          content: reply,
          timestamp: Date.now(),
          file: fileAttached
        }]);

        if (audio.ttsEnabled) {
          await audio.playAudio(reply);
          if (turnSeq !== activeTurnRef.current) return;
        }

        typewriter.startTyping(reply);
        setShouldAutoListen(true);
      } else {
        typewriter.startTyping("Received empty response from backend");
      }
    } catch (e) {
      if (turnSeq !== activeTurnRef.current) return;
      console.error("[useFamiliaLogic] Chat failed:", e);
      typewriter.startTyping("Connection failed: " + (e.message || e));
    } finally {
      if (turnSeq === activeTurnRef.current) {
        setIsLoading(false);
      }
    }
  };

  const processIncomingNetworkPrompt = async (item) => {
    if (!item || !item.prompt || isLoading || networkQueue.isProcessingNetworkRef.current) return;

    networkQueue.isProcessingNetworkRef.current = true;
    audio.ensureAudioContext();

    const displayLabel = item.displayLabel || item.prompt;
    const netTurnId = `net-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const turnSeq = ++activeTurnRef.current;
    activeAssistantMsgIdRef.current = null;

    setChatHistory(prev => [...prev, {
      id: netTurnId,
      role: 'user',
      content: displayLabel,
      timestamp: Date.now()
    }]);

    setIsLoading(true);
    typewriter.clearText();

    try {
      const wailsHistory = buildWailsHistory(chatHistory);
      const res = await window.go.handlers.ChatHandler.FetchLLM(item.prompt, "", "", "", wailsHistory);
      if (turnSeq !== activeTurnRef.current) return;

      const reply = typeof res === 'string' ? res : res?.reply;

      if (reply) {
        const fileAttached = fileListener.pendingFileRef.current;
        fileListener.pendingFileRef.current = null;

        const assistantMsgId = `${netTurnId}-reply`;
        activeAssistantMsgIdRef.current = assistantMsgId;

        setChatHistory(prev => [...prev, {
          id: assistantMsgId,
          role: 'familia',
          content: reply,
          timestamp: Date.now(),
          file: fileAttached
        }]);

        if (audio.ttsEnabled) {
          await audio.playAudio(reply);
          if (turnSeq !== activeTurnRef.current) return;
        }

        typewriter.startTyping(reply);
      } else {
        typewriter.startTyping("Received empty response from backend");
      }
    } catch (e) {
      if (turnSeq !== activeTurnRef.current) return;
      console.error("[useFamiliaLogic] Failed processing incoming agent prompt:", e);
      typewriter.startTyping("Connection failed: " + (e.message || e));
    } finally {
      if (turnSeq === activeTurnRef.current) {
        setIsLoading(false);
      }
      networkQueue.isProcessingNetworkRef.current = false;
    }
  };

  const canProcessNetwork = (
    !isLoading &&
    !typewriter.isTyping &&
    !audio.isSpeaking &&
    !recorder.isRecording
  );

  const networkQueue = useNetworkQueue({
    onProcessItem: processIncomingNetworkPrompt,
    canProcess: canProcessNetwork
  });

  const isUserTyping = inputText.trim().length > 0 && !recorder.isRecording;
  const isAgentBusy = audio.isSpeaking || typewriter.isTyping || isLoading;

  useEffect(() => {
    if (window.go?.handlers?.ProactiveHandler?.UpdateInteractionState) {
      window.go.handlers.ProactiveHandler.UpdateInteractionState(
        Boolean(isUserTyping),
        Boolean(recorder.isRecording),
        Boolean(isAgentBusy)
      ).catch(() => {});
    }
  }, [isUserTyping, recorder.isRecording, isAgentBusy]);

  const proactiveDepsRef = useRef({});
  proactiveDepsRef.current = {
    isLoading,
    isRecording: recorder.isRecording,
    isSpeaking: audio.isSpeaking,
    isTyping: typewriter.isTyping,
    hasDraft: inputText.trim().length > 0,
    audio,
    typewriter
  };

  useEffect(() => {
    const handleProactiveMessage = (data) => {
      const msg = data?.message;
      if (!msg || typeof msg !== 'string') return;

      const deps = proactiveDepsRef.current;
      if (deps.isLoading || deps.isRecording || deps.isSpeaking || deps.isTyping || deps.hasDraft) {
        return;
      }

      activeTurnRef.current += 1;
      const assistantMsgId = `proactive-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      activeAssistantMsgIdRef.current = assistantMsgId;

      setChatHistory(prev => [...prev, {
        id: assistantMsgId,
        role: 'familia',
        content: msg,
        timestamp: data?.timestamp || Date.now()
      }]);

      if (deps.audio?.ttsEnabled) {
        deps.audio.playAudio(msg).catch(() => {});
      }

      deps.typewriter?.startTyping(msg);
    };

    let cancelProactive;
    if (typeof EventsOn === 'function') {
      cancelProactive = EventsOn('proactive_message', handleProactiveMessage);
    } else if (window.runtime?.EventsOn) {
      cancelProactive = window.runtime.EventsOn('proactive_message', handleProactiveMessage);
    }

    return () => {
      if (typeof cancelProactive === 'function') {
        cancelProactive();
      } else if (typeof EventsOff === 'function') {
        EventsOff('proactive_message');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('proactive_message');
      }
    };
  }, []);

  // Auto-listen trigger after speech/typing concludes
  useEffect(() => {
    if (
      shouldAutoListen &&
      !typewriter.isTyping &&
      !audio.isSpeaking &&
      !isLoading &&
      networkQueue.networkQueueLength === 0
    ) {
      setShouldAutoListen(false);
      if (!recorder.isRecording) {
        recorder.startRecording();
      }
    }
  }, [
    shouldAutoListen,
    typewriter.isTyping,
    audio.isSpeaking,
    isLoading,
    recorder.isRecording,
    networkQueue.networkQueueLength
  ]);

  useEffect(() => {
    if (!isLoading && !audio.isSpeaking && !typewriter.isTyping) {
      activeAssistantMsgIdRef.current = null;
    }
  }, [isLoading, audio.isSpeaking, typewriter.isTyping]);

  const stopGeneration = () => {
    activeTurnRef.current += 1;
    setShouldAutoListen(false);
    setIsLoading(false);
    audio.stopAudio();
    typewriter.clearText();

    const interruptedMsgId = activeAssistantMsgIdRef.current;
    activeAssistantMsgIdRef.current = null;
    if (interruptedMsgId) {
      setChatHistory(prev => prev.filter(m => m.id !== interruptedMsgId));
    }

    if (window.go?.handlers?.ChatHandler?.CancelCurrentRequest) {
      window.go.handlers.ChatHandler.CancelCurrentRequest().catch(() => {});
    }
  };

  return {
    state: {
      inputText,
      displayedText: typewriter.displayedText,
      isTyping: typewriter.isTyping,
      isSpeaking: audio.isSpeaking,
      isLoading,
      ttsEnabled: audio.ttsEnabled,
      chatHistory,
      isRecording: recorder.isRecording,
      selectedImage,
      selectedDocument,
      latestFile: fileListener.latestFile
    },
    actions: {
      setInputText,
      setTtsEnabled: audio.setTtsEnabled,
      sendMessage,
      stopGeneration,
      playAudio: audio.playAudio,
      startRecording: recorder.startRecording,
      stopRecording: recorder.stopRecording,
      toggleRecording: recorder.toggleRecording,
      setSelectedImage,
      setSelectedDocument,
      openFile: fileListener.openFile,
      openFolder: fileListener.openFolder,
      clearLatestFile: fileListener.clearLatestFile
    },
    refs: {
      analyserRef: audio.analyserRef
    }
  };
}

