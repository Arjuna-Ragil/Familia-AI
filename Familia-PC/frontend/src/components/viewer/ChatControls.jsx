import { FileText, ExternalLink, FolderOpen, X, Ghost, Move, Eye, Volume2, VolumeX, RotateCcwClock, Settings, Plus, Send, Mic, MicOff, Square } from 'lucide-react';

export default function ChatControls({
  state,
  actions,
  characterName = 'Familia',
  isGhostMode = false,
  showChatLog = false,
  setShowChatLog,
  setUiHidden,
  setIsSettingsOpen,
  onFileChange
}) {
  const isBusy = Boolean(state.isLoading || state.isSpeaking || state.isTyping);
  return (
    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 w-7/8 max-w-xl flex flex-col items-center z-30 pointer-events-auto">
      {/* Selected Image Preview */}
      {state.selectedImage && (
        <div className="relative w-full self-start mb-2">
          <img
            src={state.selectedImage}
            alt="Selected preview"
            className="rounded-lg shadow-lg max-h-32 object-contain bg-black/20 border border-white/20"
          />
          <button
            onClick={() => actions.setSelectedImage(null)}
            className="absolute -top-2 -left-2 bg-red-500 text-white rounded-full p-1 shadow-md hover:bg-red-600 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Attached Document Preview */}
      {state.selectedDocument && (
        <div className="w-full mb-2 p-2 px-3 bg-white/95 backdrop-blur-md border border-purple-300 rounded-lg shadow-xl flex items-center justify-between gap-3 text-sm pointer-events-auto transition-all">
          <div className="flex items-center gap-2 overflow-hidden text-gray-800">
            <FileText size={20} className="text-purple-600 shrink-0" />
            <div className="flex flex-col truncate">
              <span className="font-bold text-[10px] text-purple-600 uppercase tracking-wider">Dokumen Terlampir</span>
              <span className="truncate text-xs font-semibold" title={state.selectedDocument.name}>
                {state.selectedDocument.name}{' '}
                <span className="text-gray-400 font-normal">
                  ({(state.selectedDocument.size / 1024).toFixed(1)} KB)
                </span>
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

      {/* Latest Generated Document Notif */}
      {state.latestFile && (
        <div className="w-full mb-2 p-2 px-3 bg-white/95 backdrop-blur-md border border-blue-300 rounded-lg shadow-xl flex items-center justify-between gap-3 text-sm pointer-events-auto transition-all">
          <div className="flex items-center gap-2 overflow-hidden text-gray-800">
            <FileText size={20} className="text-blue-600 shrink-0" />
            <div className="flex flex-col truncate">
              <span className="font-bold text-[10px] text-blue-600 uppercase tracking-wider">Dokumen Dibuat</span>
              <span className="truncate text-xs font-semibold" title={state.latestFile.fileName}>
                {state.latestFile.fileName}
              </span>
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

      {/* Action Bar */}
      <div className="mb-2 flex items-center gap-1.5">
        {isGhostMode && (
          <div
            className="pointer-events-none select-none bg-white/70 text-gray-800 p-1.5 rounded-full shadow-md border border-white/50 animate-pulse flex items-center justify-center w-7 h-7"
            title="Ghost Mode Active (Win + Alt + H)"
          >
            <Ghost size={14} />
          </div>
        )}

        <div className="bg-white/40 hover:bg-white/50 backdrop-blur-md rounded-xl shadow-lg border border-white/40 px-2.5 py-1 flex items-center gap-1.5 transition-all">
          <div
            style={{ "--wails-draggable": "drag" }}
            className="p-1.5 rounded-full text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-grab active:cursor-grabbing"
            title="Drag to move window"
          >
            <Move size={16} />
          </div>

          <button
            onClick={() => setUiHidden(true)}
            className="p-1.5 rounded-full text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
            title="Hide UI"
          >
            <Eye size={16} />
          </button>

          <button
            onClick={() => actions.setTtsEnabled(!state.ttsEnabled)}
            className="p-1.5 rounded-full text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
            title={state.ttsEnabled ? "Mute Voice (TTS)" : "Unmute Voice"}
          >
            {state.ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} className="text-red-500" />}
          </button>

          <button
            onClick={() => setShowChatLog(!showChatLog)}
            className={`p-1.5 rounded-full active:scale-95 transition-all cursor-pointer ${showChatLog ? 'bg-black text-white shadow-sm' : 'text-gray-600 hover:text-black hover:bg-black/5'
              }`}
            title="Toggle Chat History"
          >
            <RotateCcwClock size={16} />
          </button>

          <button
            onClick={() => setIsSettingsOpen(true)}
            className="p-1.5 rounded-full text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
            title="Settings"
          >
            <Settings size={16} />
          </button>
        </div>
      </div>

      {/* Input Bar */}
      <div className="w-full flex items-center bg-white/60 hover:bg-white/75 focus-within:bg-white/95 focus-within:ring-2 focus-within:ring-black/10 focus-within:border-black/30 backdrop-blur-md rounded-2xl shadow-xl border border-white/40 px-2 py-1.5 transition-all">
        <label
          className={`shrink-0 flex items-center justify-center w-9 h-9 rounded-full cursor-pointer text-gray-600 hover:text-gray-900 hover:bg-black/5 active:scale-95 transition-all ${state.isLoading || state.isTyping ? 'opacity-50 pointer-events-none' : ''
            }`}
          title="Add image or document (.png, .jpg, .docx, .pdf, .pptx, .xlsx, .txt, .md)"
        >
          <Plus size={20} className="stroke-[2.5]" />
          <input
            type="file"
            accept="image/*,.docx,.pdf,.pptx,.xlsx,.txt,.md,.json,.csv,.log,.yaml"
            onChange={onFileChange}
            className="hidden"
            disabled={isBusy}
          />
        </label>

        <input
          type="text"
          value={state.inputText}
          onChange={(e) => actions.setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isBusy) {
              actions.sendMessage(state.inputText);
              actions.setInputText("");
            }
          }}
          disabled={isBusy}
          placeholder={
            state.isLoading
              ? "Thinking..."
              : state.isSpeaking || state.isTyping
                ? `${characterName} is talking...`
                : `Talk to ${characterName}...`
          }
          className="flex-1 min-w-0 bg-transparent px-3 py-1.5 text-gray-800 placeholder-gray-500 text-base focus:outline-none border-none outline-none disabled:opacity-50"
        />

        {isBusy ? (
          <button
            onClick={actions.stopGeneration}
            className="shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-red-500 hover:bg-red-600 text-white active:scale-90 shadow-md transition-all cursor-pointer"
            title="Stop response"
          >
            <Square size={14} className="fill-current" />
          </button>
        ) : state.inputText.trim() && !state.isRecording ? (
          <button
            onClick={() => {
              actions.sendMessage(state.inputText);
              actions.setInputText("");
            }}
            className="shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-black text-white hover:bg-neutral-800 active:scale-90 shadow-md transition-all cursor-pointer"
            title="Send message"
          >
            <Send size={16} className="stroke-[2.5]" />
          </button>
        ) : (
          <button
            onClick={actions.toggleRecording}
            className={`shrink-0 flex items-center justify-center w-9 h-9 rounded-full transition-all cursor-pointer ${state.isRecording
                ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse shadow-md'
                : 'text-gray-600 hover:text-gray-900 hover:bg-black/5 active:scale-95'
              }`}
            title={state.isRecording ? "Stop Recording" : "Start Recording"}
          >
            {state.isRecording ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
        )}
      </div>
    </div>
  );
}
