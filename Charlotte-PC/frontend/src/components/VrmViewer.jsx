import { useState, useEffect } from 'react';
import VrmScene from './VrmScene';
import { useCharlotteLogic } from '../hooks/useCharlotteLogic';
import { useWakeWord } from '../hooks/useWakeWord';
import { Mic, MicOff, RotateCcwClock, Volume2, VolumeX, X, Eye, EyeOff, Image, Shirt, Ghost, FileText, FolderOpen, ExternalLink, Paperclip } from 'lucide-react';
import { EventsOn, EventsOff } from '../../wailsjs/runtime/runtime';
import charlotteModelUrl from '../assets/model/Charlotte.vrm?url';
import charlotteHomeModelUrl from '../assets/model/Charlotte-Home.vrm?url';
import charlotteFormalModelUrl from '../assets/model/Charlotte-formal.vrm?url';
import charlotteWalkModelUrl from '../assets/model/Charlotte-walk.vrm?url';
import charlotteOfficeModelUrl from '../assets/model/Charlotte-office.vrm?url';

const MODELS = [
  { name: 'Default', url: charlotteModelUrl },
  { name: 'Home', url: charlotteHomeModelUrl },
  { name: 'Formal', url: charlotteFormalModelUrl },
  { name: 'Walk', url: charlotteWalkModelUrl },
  { name: 'Office', url: charlotteOfficeModelUrl },
];

export default function VrmViewer() {
  const { state, actions, refs } = useCharlotteLogic();
  const [showChatLog, setShowChatLog] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [currentModelIndex, setCurrentModelIndex] = useState(0);
  const [loadingState, setLoadingState] = useState('entering');
  const [showOutfitMenu, setShowOutfitMenu] = useState(false);
  const [isGhostMode, setIsGhostMode] = useState(false);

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

  useWakeWord("charlotte", handleWakeWord, 0.75);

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

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      actions.setSelectedImage(event.target.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDocumentChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      actions.setSelectedDocument({
        name: file.name,
        base64: event.target.result,
        size: file.size
      });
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
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 w-7/8 max-w-3xl p-2 text-center pointer-events-none z-10">
          <p className="leading-relaxed min-h-24 font-sans font-bold text-white tracking-wide" style={{ textShadow: '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0px 2px 0 #000, 2px 0px 0 #000, 0px -2px 0 #000, -2px 0px 0 #000' }}>
            {state.isRecording 
              ? <span className="animate-pulse opacity-70">Charlotte is listening...</span> 
              : state.isLoading 
                ? <span className="animate-pulse opacity-70">Charlotte is thinking...</span> 
                : state.displayedText}
          </p>
        </div>
      )}

      {showChatLog && !uiHidden && (
        <div className="absolute top-12 left-4 bottom-24 w-80 bg-white/90 backdrop-blur-md border border-gray-200 rounded-lg shadow-xl flex flex-col overflow-hidden z-30 pointer-events-auto">
          <div className="p-4 bg-gray-100 border-b border-gray-200 font-bold text-gray-700 flex justify-between items-center">
            <span>Chat History</span>
            <button onClick={() => setShowChatLog(false)} className="text-gray-500 hover:text-gray-800 text-lg leading-none">&times;</button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {state.chatHistory.length === 0 ? (
              <div className="text-gray-400 text-sm italic">No messages yet.</div>
            ) : (
              state.chatHistory.map((msg, idx) => (
                <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <span className="text-xs font-semibold text-gray-500 mb-1">{msg.role === 'user' ? 'You' : 'Charlotte'}</span>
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
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-7/8 max-w-xl flex flex-col items-center z-30 pointer-events-auto">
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

          <div className="flex gap-2 items-center w-full">
            <label className={`shrink-0 flex items-center justify-center p-2 rounded-full shadow-lg transition-all cursor-pointer bg-white/50 hover:bg-white backdrop-blur-md text-gray-700 ${state.isLoading || state.isTyping ? 'opacity-50 pointer-events-none' : ''}`} title="Upload Image">
              <Image size={24} />
              <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" disabled={state.isLoading || state.isTyping} />
            </label>

            <label className={`shrink-0 flex items-center justify-center p-2 rounded-full shadow-lg transition-all cursor-pointer bg-white/50 hover:bg-white backdrop-blur-md text-gray-700 ${state.isLoading || state.isTyping ? 'opacity-50 pointer-events-none' : ''}`} title="Upload Document (.docx, .pdf, .txt, .md)">
              <Paperclip size={24} />
              <input 
                type="file" 
                accept=".docx,.pdf,.txt,.md,.json,.csv,.log,.yaml" 
                onChange={handleDocumentChange} 
                className="hidden" 
                disabled={state.isLoading || state.isTyping} 
              />
            </label>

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
              placeholder={state.isLoading ? "Thinking..." : state.isTyping ? "Charlotte is talking..." : "Talk to Charlotte..."}
              className="w-full p-2 rounded-md bg-white/50 backdrop-blur-md border/10 shadow-lg text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-400 transition-all text-lg disabled:opacity-50"
            />

            <button
              onClick={actions.toggleRecording}
              disabled={state.isLoading || state.isTyping}
              className={`shrink-0 flex items-center justify-center p-2 rounded-full shadow-lg transition-all ${state.isRecording
                  ? 'bg-red-500 hover:bg-red-600 border-red-600 text-white animate-pulse'
                  : 'bg-white/50 hover:bg-white backdrop-blur-md text-gray-700'
                } disabled:opacity-50 text-xl`}
              title={state.isRecording ? "Stop Recording" : "Start Recording"}
            >
              {state.isRecording ? <MicOff size={24} /> : <Mic size={24} />}
            </button>
          </div>
        </div>
      )}

      <div className="absolute top-0 left-0 w-full flex flex-row items-center justify-between p-2 px-6 z-30 pointer-events-auto">
        <div className="flex gap-2">
          <button
            onClick={() => setUiHidden(!uiHidden)}
            className={`bg-white/50 hover:bg-white/80 text-gray-800 p-1 rounded shadow border text-sm font-medium transition-colors ${uiHidden ? 'opacity-10 border-0' : 'opacity-100'}`}
          >
            {uiHidden ? <EyeOff /> : <Eye />}
          </button>
          {!uiHidden && (
            <>
              <button
                onClick={() => setShowChatLog(!showChatLog)}
                className="bg-white/50 hover:bg-white/80 text-gray-800 p-1 rounded shadow border text-sm font-medium transition-colors"
                title="Toggle Chat History"
              >
                {showChatLog ? <X /> : <RotateCcwClock />}
              </button>
            </>
          )}
        </div>

        <div
          style={{ "--wails-draggable": "drag" }}
          className="w-full h-8 z-20 cursor-move"
        ></div>

        <div className='flex gap-2 relative'>
          {!uiHidden && (
            <div className="relative">
              <button
                onClick={() => setShowOutfitMenu(!showOutfitMenu)}
                className="bg-white/50 hover:bg-white/80 text-gray-800 p-1 rounded shadow border text-sm font-medium transition-colors"
                title="Change Clothing"
              >
                <Shirt />
              </button>
              
              {showOutfitMenu && (
                <div className="absolute top-full right-0 mt-2 bg-white/90 backdrop-blur-md rounded shadow-xl border border-gray-200 overflow-hidden flex flex-col min-w-32 z-50">
                  {MODELS.map((model, idx) => (
                    <button
                      key={model.name}
                      onClick={() => {
                        handleModelChange(idx);
                        setShowOutfitMenu(false);
                      }}
                      className={`text-left px-4 py-2 text-sm hover:bg-blue-100 transition-colors ${currentModelIndex === idx ? 'bg-blue-50 font-bold text-blue-600' : 'text-gray-700'}`}
                    >
                      {model.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="relative">
            {!uiHidden ? (
              <button
                onClick={() => actions.setTtsEnabled(!state.ttsEnabled)}
                className="bg-white/50 hover:bg-white/80 text-gray-800 rounded shadow border text-sm font-medium transition-colors p-1"
              >
                {state.ttsEnabled ? <Volume2 /> : <VolumeX />}
              </button>
            ) : isGhostMode ? (
              <div className="w-8.5 h-8.5 invisible pointer-events-none" />
            ) : null}

            {isGhostMode && (
              <div 
                className="absolute top-full left-1/2 -translate-x-1/2 mt-2 pointer-events-none select-none bg-white/50 text-gray-800 p-1.5 rounded shadow border animate-pulse flex items-center justify-center"
                title="Ghost Mode Active"
              >
                <Ghost size={16} />
              </div>
            )}
          </div>
        </div>
      </div>

      <VrmScene
        key={MODELS[currentModelIndex].url}
        analyserRef={refs.analyserRef}
        modelUrl={MODELS[currentModelIndex].url}
        onModelLoad={handleModelLoad}
      />
    </div>
  );
}
