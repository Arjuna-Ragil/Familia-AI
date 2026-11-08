import { useState, useEffect } from 'react';
import VrmScene from './VrmScene';
import SettingsOverlay from './SettingsOverlay';
import { useCharlotteLogic } from '../hooks/useCharlotteLogic';
import { useWakeWord } from '../hooks/useWakeWord';
import { Mic, MicOff, RotateCcwClock, Volume2, VolumeX, X, Eye, EyeOff, Plus, Send, Settings, Ghost, FileText, FolderOpen, ExternalLink, Move } from 'lucide-react';
import { EventsOn, EventsOff } from '../../wailsjs/runtime/runtime';
import defaultFallbackModelUrl from '../assets/model/default.vrm?url';

export default function VrmViewer() {
  const { state, actions, refs } = useCharlotteLogic();
  const [showChatLog, setShowChatLog] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [loadingState, setLoadingState] = useState('entering');
  const [isGhostMode, setIsGhostMode] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // UI & Audio Preferences
  const [voiceVolume, setVoiceVolume] = useState(() => {
    const saved = localStorage.getItem('charlotte_voice_vol');
    return saved !== null ? parseFloat(saved) : 1.0;
  });
  const [voicePitch, setVoicePitch] = useState(() => {
    const saved = localStorage.getItem('charlotte_voice_pitch');
    return saved !== null ? parseInt(saved, 10) : 150;
  });
  const [wakeWordSensitivity, setWakeWordSensitivity] = useState(() => {
    const saved = localStorage.getItem('charlotte_wakeword_sens');
    return saved !== null ? parseFloat(saved) : 0.75;
  });
  const [wakeWord, setWakeWord] = useState(() => localStorage.getItem('charlotte_wakeword') || '');
  const [wakeWordEnabled, setWakeWordEnabled] = useState(() => localStorage.getItem('charlotte_wakeword_enabled') !== 'false');

  // Dynamic Persona (Character & User Name)
  const [characterName, setCharacterName] = useState(() => localStorage.getItem('charlotte_char_name') || 'Charlotte');
  const [userName, setUserName] = useState(() => localStorage.getItem('charlotte_user_name') || 'You');

  // Load Initial Persona from Backend Config
  useEffect(() => {
    const loadInitialPersona = async () => {
      try {
        if (window?.go?.handlers?.SettingsHandler?.GetConfig) {
          const cfg = await window.go.handlers.SettingsHandler.GetConfig();
          if (cfg?.persona?.characterName) {
            setCharacterName(cfg.persona.characterName);
            localStorage.setItem('charlotte_char_name', cfg.persona.characterName);
          }
          if (cfg?.persona?.userName) {
            setUserName(cfg.persona.userName);
            localStorage.setItem('charlotte_user_name', cfg.persona.userName);
          }
        }
      } catch (err) {
        console.warn('[VrmViewer] Failed to load initial persona config:', err);
      }
    };
    loadInitialPersona();
  }, []);

  const handleConfigSaved = (newConfig) => {
    if (newConfig?.persona?.characterName) {
      setCharacterName(newConfig.persona.characterName);
      localStorage.setItem('charlotte_char_name', newConfig.persona.characterName);
    }
    if (newConfig?.persona?.userName) {
      setUserName(newConfig.persona.userName);
      localStorage.setItem('charlotte_user_name', newConfig.persona.userName);
    }
  };

  // Dynamic 3D Models
  const [models, setModels] = useState([
    { name: 'Default', url: defaultFallbackModelUrl, isDefault: true }
  ]);
  const [currentModelIndex, setCurrentModelIndex] = useState(0);
  const [activeModelBlobUrl, setActiveModelBlobUrl] = useState(defaultFallbackModelUrl);

  // Efek konversi model .vrm dari backend menjadi Blob URL lokal di memori browser
  // Ini 100% memecahkan error 404/HTML fallback ("<!DOCTYPE ... is not valid JSON") pada Vite dev server
  useEffect(() => {
    let activeObjectUrl = null;
    let isCancelled = false;

    const prepareModel = async () => {
      const selectedModel = models[currentModelIndex];
      if (!selectedModel) return;

      if (selectedModel.isDefault) {
        if (!isCancelled) {
          setActiveModelBlobUrl(selectedModel.url);
        }
        return;
      }

      try {
        const fileName = selectedModel.fileName || selectedModel.name + '.vrm';
        let base64 = null;
        if (window?.go?.handlers?.SettingsHandler?.GetModelBase64) {
          base64 = await window.go.handlers.SettingsHandler.GetModelBase64(fileName);
        }

        if (base64 && !isCancelled) {
          const res = await fetch("data:application/octet-stream;base64," + base64);
          const blob = await res.blob();
          activeObjectUrl = URL.createObjectURL(blob);
          if (!isCancelled) {
            setActiveModelBlobUrl(activeObjectUrl);
          }
        } else if (!isCancelled) {
          setActiveModelBlobUrl(selectedModel.url);
        }
      } catch (err) {
        console.error('[VrmViewer] Failed preparing VRM Blob URL:', err);
        if (!isCancelled) {
          setActiveModelBlobUrl(selectedModel.url);
        }
      }
    };

    prepareModel();

    return () => {
      isCancelled = true;
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
    };
  }, [currentModelIndex, models]);

  const loadAvailableModels = async () => {
    try {
      let backendModels = null;
      // Coba berulang (retry) jika window.go sedang dalam proses inisialisasi oleh Wails
      for (let attempt = 0; attempt < 15; attempt++) {
        if (window?.go?.handlers?.SettingsHandler?.GetModels) {
          backendModels = await window.go.handlers.SettingsHandler.GetModels();
          if (Array.isArray(backendModels)) {
            break;
          }
        }
        await new Promise(res => setTimeout(res, 200));
      }

      console.log('[VrmViewer] Model ditemukan dari backend:', backendModels);

      if (backendModels && backendModels.length > 0) {
        setModels(backendModels.map(m => ({
          name: m.name,
          fileName: m.fileName,
          url: m.url,
          isDefault: false
        })));
      } else {
        // Fallback jika folder models masih kosong
        setModels([{ name: 'Default', url: defaultFallbackModelUrl, isDefault: true }]);
      }
    } catch (err) {
      console.warn('[VrmViewer] Failed to load models from backend:', err);
    }
  };

  useEffect(() => {
    loadAvailableModels();
  }, []);

  const handleImportModel = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.ImportModel) {
        const updated = await window.go.handlers.SettingsHandler.ImportModel();
        if (updated && updated.length > 0) {
          setModels(updated.map(m => ({
            name: m.name,
            fileName: m.fileName,
            url: m.url,
            isDefault: false
          })));
          handleModelChange(updated.length - 1);
        }
      }
    } catch (err) {
      console.error('[VrmViewer] Failed to import model:', err);
    }
  };

  const handleDeleteModel = async (fileName) => {
    try {
      if (window.go?.handlers?.SettingsHandler?.DeleteModel) {
        await window.go.handlers.SettingsHandler.DeleteModel(fileName);
        await loadAvailableModels();
        setCurrentModelIndex(0);
      }
    } catch (err) {
      console.error('[VrmViewer] Failed to delete model:', err);
    }
  };

  useEffect(() => {
    const handleGhostMode = (enabled) => {
      setIsGhostMode(Boolean(enabled));
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('ghost_mode', handleGhostMode);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('ghost_mode', handleGhostMode);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('ghost_mode');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('ghost_mode');
      }
    };
  }, []);

  const handleWakeWord = () => {
    actions.startRecording();
  };

  const activeWakeWord = (wakeWord.trim() || characterName.trim().split(/\s+/)[0] || 'charlotte').toLowerCase();
  useWakeWord(activeWakeWord, handleWakeWord, wakeWordSensitivity, wakeWordEnabled);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoadingState('loading');
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  const handleModelChange = (index) => {
    if (index === currentModelIndex) return;
    setLoadingState('entering');
    setTimeout(() => {
      setLoadingState('loading');
    }, 50);
    setCurrentModelIndex(index);
  };

  const handleModelLoad = () => {
    setTimeout(() => {
      setLoadingState('exiting');
      setTimeout(() => {
        setLoadingState('hidden');
      }, 700);
    }, 2000);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      if (isImage) {
        actions.setSelectedImage(event.target.result);
      } else {
        actions.setSelectedDocument({
          name: file.name,
          base64: event.target.result,
          size: file.size
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-transparent">
      <div className={`absolute inset-0 z-50 pointer-events-none flex flex-col justify-center overflow-hidden ${loadingState === 'hidden' ? 'hidden' : ''}`}>
        <div
          className={`w-full h-full bg-white/95 backdrop-blur-md flex flex-row items-center justify-center gap-8
            ${loadingState === 'entering' ? '-translate-x-full transition-none' : ''}
            ${loadingState === 'loading' ? 'translate-x-0 transition-transform duration-700 ease-out' : ''}
            ${loadingState === 'exiting' ? 'translate-x-full transition-transform duration-700 ease-in' : ''}
          `}
        >
          <span className="text-gray-800 text-5xl font-black italic tracking-widest uppercase">Changing...</span>
        </div>
      </div>

      {(state.displayedText || state.isLoading || state.isRecording) && (
        <div className="absolute bottom-34 left-1/2 -translate-x-1/2 w-7/8 max-w-3xl p-2 text-center pointer-events-none z-10">
          <p className="leading-relaxed min-h-24 font-sans font-bold text-white tracking-wide" style={{ textShadow: '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0px 2px 0 #000, 2px 0px 0 #000, 0px -2px 0 #000, -2px 0px 0 #000' }}>
            {state.isRecording 
              ? <span className="animate-pulse opacity-70">{characterName} is listening...</span> 
              : state.isLoading 
                ? <span className="animate-pulse opacity-70">{characterName} is thinking...</span> 
                : state.displayedText}
          </p>
        </div>
      )}

      {showChatLog && !uiHidden && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 bottom-36 w-7/8 max-w-md bg-white/95 backdrop-blur-md border border-gray-200/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden z-30 pointer-events-auto">
          <div className="p-3.5 bg-gray-100/90 border-b border-gray-200 font-bold text-gray-800 flex justify-between items-center text-sm">
            <span>Chat History</span>
            <button
              onClick={() => setShowChatLog(false)}
              className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-black/5 transition-colors cursor-pointer"
              title="Close History"
            >
              <X size={16} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {state.chatHistory.length === 0 ? (
              <div className="text-gray-400 text-sm italic">No messages yet.</div>
            ) : (
              state.chatHistory.map((msg, idx) => (
                <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <span className="text-xs font-semibold text-gray-500 mb-1">{msg.role === 'user' ? (userName || 'You') : characterName}</span>
                  <div className={`px-3 py-2 rounded-lg text-sm max-w-[90%] ${msg.role === 'user' ? 'bg-blue-500 text-white rounded-br-none' : 'bg-gray-200 text-gray-800 rounded-bl-none'}`}>
                    {msg.content}
                  </div>
                  {msg.document && (
                    <div className="mt-1 px-2.5 py-1 bg-blue-500/80 border border-blue-400 rounded-md flex items-center gap-1.5 text-xs text-white max-w-[90%] shadow-sm">
                      <FileText size={13} className="shrink-0" />
                      <span className="truncate font-medium">{msg.document.name}</span>
                    </div>
                  )}
                  {msg.file && (
                    <div className="mt-2 p-2.5 bg-blue-50/95 border border-blue-200 rounded-lg shadow-sm flex flex-col gap-2 max-w-[90%]">
                      <div className="flex items-center gap-2 text-blue-900 font-semibold text-xs truncate">
                        <FileText size={16} className="text-blue-600 shrink-0" />
                        <span className="truncate" title={msg.file.fileName}>{msg.file.fileName}</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => actions.openFile(msg.file.filePath)}
                          className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium shadow-sm transition-colors cursor-pointer"
                        >
                          <ExternalLink size={12} /> Buka
                        </button>
                        <button
                          onClick={() => actions.openFolder(msg.file.filePath)}
                          className="flex items-center gap-1 px-2 py-1 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded text-xs font-medium transition-colors cursor-pointer"
                        >
                          <FolderOpen size={12} /> Folder
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {!uiHidden && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 w-7/8 max-w-xl flex flex-col items-center z-30 pointer-events-auto">
          {state.selectedImage && (
            <div className="relative w-full self-start mb-2">
              <img src={state.selectedImage} alt="Selected preview" className="rounded-lg shadow-lg max-h-32 object-contain bg-black/20 border border-white/20" />
              <button
                onClick={() => actions.setSelectedImage(null)}
                className="absolute -top-2 -left-2 bg-red-500 text-white rounded-full p-1 shadow-md hover:bg-red-600"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {state.latestFile && (
            <div className="w-full mb-2 p-2 px-3 bg-white/95 backdrop-blur-md border border-blue-300 rounded-lg shadow-xl flex items-center justify-between gap-3 text-sm pointer-events-auto transition-all">
              <div className="flex items-center gap-2 overflow-hidden text-gray-800">
                <FileText size={20} className="text-blue-600 shrink-0" />
                <div className="flex flex-col truncate">
                  <span className="font-bold text-[10px] text-blue-600 uppercase tracking-wider">Dokumen Dibuat</span>
                  <span className="truncate text-xs font-semibold" title={state.latestFile.fileName}>{state.latestFile.fileName}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => actions.openFile(state.latestFile.filePath)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium shadow transition-colors cursor-pointer"
                >
                  <ExternalLink size={12} /> Buka
                </button>
                <button
                  onClick={() => actions.openFolder(state.latestFile.filePath)}
                  className="flex items-center gap-1 p-1 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded text-xs transition-colors cursor-pointer"
                  title="Buka Folder"
                >
                  <FolderOpen size={14} />
                </button>
                <button
                  onClick={actions.clearLatestFile}
                  className="text-gray-400 hover:text-gray-600 p-0.5 ml-0.5 cursor-pointer"
                  title="Tutup Notifikasi"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {state.selectedDocument && (
            <div className="w-full mb-2 p-2 px-3 bg-white/95 backdrop-blur-md border border-purple-300 rounded-lg shadow-xl flex items-center justify-between gap-3 text-sm pointer-events-auto transition-all">
              <div className="flex items-center gap-2 overflow-hidden text-gray-800">
                <FileText size={20} className="text-purple-600 shrink-0" />
                <div className="flex flex-col truncate">
                  <span className="font-bold text-[10px] text-purple-600 uppercase tracking-wider">Dokumen Terlampir</span>
                  <span className="truncate text-xs font-semibold" title={state.selectedDocument.name}>
                    {state.selectedDocument.name} <span className="text-gray-400 font-normal">({(state.selectedDocument.size / 1024).toFixed(1)} KB)</span>
                  </span>
                </div>
              </div>
              <button
                onClick={() => actions.setSelectedDocument(null)}
                className="text-gray-400 hover:text-red-500 p-1 cursor-pointer transition-colors"
                title="Hapus Lampiran"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Action Bar Dock (Above Input Bar) */}
          <div className="mb-2 flex items-center gap-1.5">
            {/* Ghost Mode Indicator right beside the dock */}
            {isGhostMode && (
              <div
                className="pointer-events-none select-none bg-white/70 text-gray-800 p-1.5 rounded-full shadow-md border border-white/50 animate-pulse flex items-center justify-center w-7 h-7"
                title="Ghost Mode Active (Win + Alt + H)"
              >
                <Ghost size={14} />
              </div>
            )}

            {/* Horizontal Pill Dock */}
            <div className="bg-white/40 hover:bg-white/50 backdrop-blur-md rounded-xl shadow-lg border border-white/40 px-2.5 py-1 flex items-center gap-1.5 transition-all">
              {/* Move / Drag Window */}
              <div
                style={{ "--wails-draggable": "drag" }}
                className="p-1.5 rounded-full text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-grab active:cursor-grabbing"
                title="Drag to move window"
              >
                <Move size={16} />
              </div>

              {/* Hide UI */}
              <button
                onClick={() => setUiHidden(true)}
                className="p-1.5 rounded-full text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
                title="Hide UI"
              >
                <Eye size={16} />
              </button>

              {/* Sound Mute/Unmute */}
              <button
                onClick={() => actions.setTtsEnabled(!state.ttsEnabled)}
                className="p-1.5 rounded-full text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
                title={state.ttsEnabled ? "Mute Voice (TTS)" : "Unmute Voice"}
              >
                {state.ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} className="text-red-500" />}
              </button>

              {/* Chat History */}
              <button
                onClick={() => setShowChatLog(!showChatLog)}
                className={`p-1.5 rounded-full active:scale-95 transition-all cursor-pointer ${
                  showChatLog ? 'bg-black text-white shadow-sm' : 'text-gray-600 hover:text-black hover:bg-black/5'
                }`}
                title="Toggle Chat History"
              >
                <RotateCcwClock size={16} />
              </button>

              {/* Settings */}
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="p-1.5 rounded-full text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
                title="Settings"
              >
                <Settings size={16} />
              </button>
            </div>
          </div>

          {/* Unified Chat Bar Container */}
          <div className="w-full flex items-center bg-white/60 hover:bg-white/75 focus-within:bg-white/95 focus-within:ring-2 focus-within:ring-black/10 focus-within:border-black/30 backdrop-blur-md rounded-2xl shadow-xl border border-white/40 px-2 py-1.5 transition-all">
            {/* Unified Add Attachment (+) Button */}
            <label
              className={`shrink-0 flex items-center justify-center w-9 h-9 rounded-full cursor-pointer text-gray-600 hover:text-gray-900 hover:bg-black/5 active:scale-95 transition-all ${
                state.isLoading || state.isTyping ? 'opacity-50 pointer-events-none' : ''
              }`}
              title="Add image or document (.png, .jpg, .docx, .pdf, .txt, .md)"
            >
              <Plus size={20} className="stroke-[2.5]" />
              <input
                type="file"
                accept="image/*,.docx,.pdf,.txt,.md,.json,.csv,.log,.yaml"
                onChange={handleFileChange}
                className="hidden"
                disabled={state.isLoading || state.isTyping}
              />
            </label>

            {/* Input Text Field */}
            <input
              type="text"
              value={state.inputText}
              onChange={(e) => actions.setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  actions.sendMessage(state.inputText);
                  actions.setInputText("");
                }
              }}
              disabled={state.isLoading || state.isTyping}
              placeholder={
                state.isLoading
                  ? "Thinking..."
                  : state.isTyping
                    ? `${characterName} is talking...`
                    : `Talk to ${characterName}...`
              }
              className="flex-1 min-w-0 bg-transparent px-3 py-1.5 text-gray-800 placeholder-gray-500 text-base focus:outline-none border-none outline-none disabled:opacity-50"
            />

            {/* Action Button: Interchange between Bold Black Send (when typing) and Mic (when empty) */}
            {state.inputText.trim() && !state.isRecording ? (
              <button
                onClick={() => {
                  actions.sendMessage(state.inputText);
                  actions.setInputText("");
                }}
                disabled={state.isLoading || state.isTyping}
                className="shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-black text-white hover:bg-neutral-800 active:scale-90 shadow-md transition-all cursor-pointer disabled:opacity-50"
                title="Send message"
              >
                <Send size={16} className="stroke-[2.5]" />
              </button>
            ) : (
              <button
                onClick={actions.toggleRecording}
                disabled={state.isLoading || state.isTyping}
                className={`shrink-0 flex items-center justify-center w-9 h-9 rounded-full transition-all cursor-pointer ${
                  state.isRecording
                    ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse shadow-md'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-black/5 active:scale-95'
                } disabled:opacity-50`}
                title={state.isRecording ? "Stop Recording" : "Start Recording"}
              >
                {state.isRecording ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Subtle Controls at bottom center when UI is hidden (Move + Show UI) */}
      {uiHidden && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 px-2 py-1 rounded-full bg-white/30 hover:bg-white/85 text-gray-800 backdrop-blur-md opacity-30 hover:opacity-100 transition-all shadow-md border border-white/40 flex items-center gap-1.5 pointer-events-auto">
          {/* Move / Drag Window when hidden */}
          <div
            style={{ "--wails-draggable": "drag" }}
            className="p-1.5 rounded-full text-gray-700 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-grab active:cursor-grabbing"
            title="Drag to move window"
          >
            <Move size={16} />
          </div>

          {/* Show UI */}
          <button
            onClick={() => setUiHidden(false)}
            className="p-1.5 rounded-full text-gray-700 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
            title="Show UI"
          >
            <EyeOff size={16} />
          </button>
        </div>
      )}

      {/* Settings Overlay Modal */}
      <SettingsOverlay
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        models={models}
        currentModelIndex={currentModelIndex}
        onSelectModel={(idx) => handleModelChange(idx)}
        onImportModel={handleImportModel}
        onDeleteModel={handleDeleteModel}
        onReloadModels={loadAvailableModels}
        voiceVolume={voiceVolume}
        setVoiceVolume={setVoiceVolume}
        voicePitch={voicePitch}
        setVoicePitch={setVoicePitch}
        wakeWordSensitivity={wakeWordSensitivity}
        setWakeWordSensitivity={setWakeWordSensitivity}
        wakeWord={wakeWord}
        setWakeWord={setWakeWord}
        wakeWordEnabled={wakeWordEnabled}
        setWakeWordEnabled={setWakeWordEnabled}
        isGhostMode={isGhostMode}
        onConfigSaved={handleConfigSaved}
      />

      {/* 3D VRM Scene */}
      {activeModelBlobUrl && (
        <VrmScene
          key={activeModelBlobUrl}
          analyserRef={refs.analyserRef}
          modelUrl={activeModelBlobUrl}
          onModelLoad={handleModelLoad}
        />
      )}
    </div>
  );
}
