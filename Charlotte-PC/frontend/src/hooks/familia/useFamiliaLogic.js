import { useState, useEffect } from 'react';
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

  const sendMessage = async (text) => {
    if (!text || !text.trim() || isLoading) return;

    audio.ensureAudioContext();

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
    typewriter.clearText();

    try {
      const wailsHistory = chatHistory.map(msg => ({
        role: msg.role === 'familia' ? 'assistant' : 'user',
        content: msg.content
      }));

      const reply = await window.go.handlers.ChatHandler.FetchLLM(text, imageToSend, docBase64, docName, wailsHistory);

      if (reply) {
        const fileAttached = fileListener.pendingFileRef.current;
        fileListener.pendingFileRef.current = null;

        setChatHistory(prev => [...prev, {
          role: 'familia',
          content: reply,
          file: fileAttached
        }]);

        if (audio.ttsEnabled) {
          await audio.playAudio(reply);
        }

        typewriter.startTyping(reply);
        setShouldAutoListen(true);
      } else {
        typewriter.startTyping("Received empty response from backend");
      }
    } catch (e) {
      console.error("[useFamiliaLogic] Chat failed:", e);
      typewriter.startTyping("Connection failed: " + (e.message || e));
    } finally {
      setIsLoading(false);
    }
  };

  const processIncomingNetworkPrompt = async (item) => {
    if (!item || !item.prompt || isLoading || networkQueue.isProcessingNetworkRef.current) return;

    networkQueue.isProcessingNetworkRef.current = true;
    audio.ensureAudioContext();

    const displayLabel = item.displayLabel || item.prompt;

    setChatHistory(prev => [...prev, {
      role: 'user',
      content: displayLabel
    }]);

    setIsLoading(true);
    typewriter.clearText();

    try {
      const wailsHistory = chatHistory.map(msg => ({
        role: msg.role === 'familia' ? 'assistant' : 'user',
        content: msg.content
      }));

      const reply = await window.go.handlers.ChatHandler.FetchLLM(item.prompt, "", "", "", wailsHistory);

      if (reply) {
        const fileAttached = fileListener.pendingFileRef.current;
        fileListener.pendingFileRef.current = null;

        setChatHistory(prev => [...prev, {
          role: 'familia',
          content: reply,
          file: fileAttached
        }]);

        if (audio.ttsEnabled) {
          await audio.playAudio(reply);
        }

        typewriter.startTyping(reply);
      } else {
        typewriter.startTyping("Received empty response from backend");
      }
    } catch (e) {
      console.error("[useFamiliaLogic] Failed processing incoming agent prompt:", e);
      typewriter.startTyping("Connection failed: " + (e.message || e));
    } finally {
      setIsLoading(false);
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

  return {
    state: {
      inputText,
      displayedText: typewriter.displayedText,
      isTyping: typewriter.isTyping,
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

