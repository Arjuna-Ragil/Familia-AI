import { useEffect, useRef } from 'react';
import {
  FileText,
  ExternalLink,
  FolderOpen,
  X,
  Ghost,
  Move,
  Eye,
  Volume2,
  VolumeX,
  RotateCcwClock,
  Settings,
  Plus,
  Send,
  Mic,
  MicOff,
  Square,
  MessageSquare
} from 'lucide-react';

export default function ChatControls({
  state,
  actions,
  avatarMode = '3d',
  characterName = 'Familia',
  isGhostMode = false,
  showTextInput = false,
  setShowTextInput,
  setUiHidden,
  onOpenHistory,
  onOpenSettings,
  onFileChange
}) {
  const inputRef = useRef(null);
  const isBusy = Boolean(state.isLoading || state.isSpeaking || state.isTyping);

  useEffect(() => {
    if (showTextInput) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [showTextInput]);

  return (
    <>
      {/* Left Vertical Action Bar */}
      <div
        data-interactive-ui="true"
        className="fixed left-3 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2 pointer-events-auto"
      >
        {isGhostMode && (
          <div
            className="bg-black/80 text-white p-1.5 rounded-full shadow-md border border-white/20 animate-pulse flex items-center justify-center w-8 h-8"
            title="Interaction Lock / Ghost Mode Active (Win + Alt + H)"
          >
            <Ghost size={14} />
          </div>
        )}

        <div className="bg-white/65 hover:bg-white/85 backdrop-blur-md rounded-2xl shadow-xl border border-white/50 p-1.5 flex flex-col items-center gap-1 transition-all">
          {avatarMode === '2d' && (
            <div
              style={{ '--wails-draggable': 'drag' }}
              className="p-2 rounded-xl text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-grab active:cursor-grabbing"
              title="Drag to move window"
            >
              <Move size={16} />
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowTextInput?.((v) => !v)}
            className={`p-2 rounded-xl active:scale-95 transition-all cursor-pointer ${
              showTextInput
                ? 'bg-black text-white shadow-sm'
                : 'text-gray-600 hover:text-black hover:bg-black/5'
            }`}
            title={showTextInput ? 'Hide Chat Input' : 'Open Chat Input'}
          >
            <MessageSquare size={16} />
          </button>

          {isBusy ? (
            <button
              type="button"
              onClick={actions.stopGeneration}
              className="p-2 rounded-xl bg-red-500 hover:bg-red-600 text-white active:scale-95 transition-all cursor-pointer shadow-xs"
              title="Stop response"
            >
              <Square size={14} className="fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={actions.toggleRecording}
              className={`p-2 rounded-xl active:scale-95 transition-all cursor-pointer ${
                state.isRecording
                  ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse shadow-sm'
                  : 'text-gray-600 hover:text-black hover:bg-black/5'
              }`}
              title={state.isRecording ? 'Stop Recording' : 'Voice Input (Mic)'}
            >
              {state.isRecording ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
          )}

          <button
            type="button"
            onClick={() => actions.setTtsEnabled(!state.ttsEnabled)}
            className="p-2 rounded-xl text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
            title={state.ttsEnabled ? 'Mute Voice (TTS)' : 'Unmute Voice'}
          >
            {state.ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} className="text-red-500" />}
          </button>

          <div className="w-5 h-px bg-gray-300/80 my-0.5" />

          <button
            type="button"
            onClick={onOpenHistory}
            className="p-2 rounded-xl text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
            title="Open Chat History Window"
          >
            <RotateCcwClock size={16} />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="p-2 rounded-xl text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
            title="Open Settings Window"
          >
            <Settings size={16} />
          </button>

          <button
            type="button"
            onClick={() => setUiHidden?.(true)}
            className="p-2 rounded-xl text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
            title="Hide Action Bar"
          >
            <Eye size={16} />
          </button>
        </div>
      </div>

      {/* Compact Bottom Input Bar & Attachment Notifications */}
      {(showTextInput || state.selectedImage || state.selectedDocument || state.latestFile) && (
        <div
          data-interactive-ui="true"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[380px] max-w-[88vw] flex flex-col items-center z-30 pointer-events-auto animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          {state.selectedImage && (
            <div className="relative w-full self-start mb-2">
              <img
                src={state.selectedImage}
                alt="Selected preview"
                className="rounded-lg shadow-lg max-h-32 object-contain bg-black/20 border border-white/20"
              />
              <button
                type="button"
                onClick={() => actions.setSelectedImage(null)}
                className="absolute -top-2 -left-2 bg-red-500 text-white rounded-full p-1 shadow-md hover:bg-red-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {state.selectedDocument && (
            <div className="w-full mb-2 p-2 px-3 bg-white/95 backdrop-blur-md border border-gray-200 rounded-xl shadow-lg flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2 overflow-hidden text-gray-800">
                <FileText size={18} className="text-gray-700 shrink-0" />
                <div className="flex flex-col truncate text-left">
                  <span className="font-bold text-[10px] text-gray-500 uppercase tracking-wider">Attached File</span>
                  <span className="truncate text-xs font-semibold" title={state.selectedDocument.name}>
                    {state.selectedDocument.name}{' '}
                    <span className="text-gray-400 font-normal">
                      ({(state.selectedDocument.size / 1024).toFixed(1)} KB)
                    </span>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => actions.setSelectedDocument(null)}
                className="text-gray-400 hover:text-red-500 p-1 cursor-pointer transition-colors"
                title="Remove Attachment"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {state.latestFile && (
            <div className="w-full mb-2 p-2 px-3 bg-white/95 backdrop-blur-md border border-gray-200 rounded-xl shadow-lg flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2 overflow-hidden text-gray-800">
                <FileText size={18} className="text-gray-700 shrink-0" />
                <div className="flex flex-col truncate text-left">
                  <span className="font-bold text-[10px] text-gray-500 uppercase tracking-wider">File Created</span>
                  <span className="truncate text-xs font-semibold" title={state.latestFile.fileName}>
                    {state.latestFile.fileName}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => actions.openFile(state.latestFile.filePath)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-black hover:bg-neutral-800 text-white rounded-lg text-xs font-medium shadow transition-colors cursor-pointer"
                >
                  <ExternalLink size={12} /> Open
                </button>
                <button
                  type="button"
                  onClick={() => actions.openFolder(state.latestFile.filePath)}
                  className="flex items-center gap-1 p-1 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded-lg text-xs transition-colors cursor-pointer"
                  title="Open Folder"
                >
                  <FolderOpen size={14} />
                </button>
                <button
                  type="button"
                  onClick={actions.clearLatestFile}
                  className="text-gray-400 hover:text-gray-600 p-0.5 ml-0.5 cursor-pointer"
                  title="Dismiss"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {showTextInput && (
            <div className="w-full flex items-center bg-white/85 hover:bg-white/95 focus-within:bg-white backdrop-blur-md rounded-2xl shadow-xl border border-gray-200/80 px-2 py-1.5 transition-all">
              <label
                className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-full cursor-pointer text-gray-600 hover:text-gray-900 hover:bg-black/5 active:scale-95 transition-all ${
                  isBusy ? 'opacity-50 pointer-events-none' : ''
                }`}
                title="Add image or document (.png, .jpg, .docx, .pdf, .pptx, .xlsx, .txt, .md)"
              >
                <Plus size={18} className="stroke-[2.2]" />
                <input
                  type="file"
                  accept="image/*,.docx,.pdf,.pptx,.xlsx,.txt,.md,.json,.csv,.log,.yaml"
                  onChange={onFileChange}
                  className="hidden"
                  disabled={isBusy}
                />
              </label>

              <input
                ref={inputRef}
                type="text"
                value={state.inputText}
                onChange={(e) => actions.setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setShowTextInput?.(false);
                    return;
                  }
                  if (e.key === 'Enter' && !isBusy && state.inputText.trim()) {
                    actions.sendMessage(state.inputText);
                    actions.setInputText('');
                  }
                }}
                disabled={isBusy}
                placeholder={
                  state.isLoading
                    ? 'Thinking...'
                    : state.isSpeaking || state.isTyping
                      ? `${characterName} is talking...`
                      : `Talk to ${characterName}...`
                }
                className="flex-1 min-w-0 bg-transparent px-2.5 py-1 text-gray-800 placeholder-gray-500 text-sm focus:outline-none border-none outline-none disabled:opacity-50"
              />

              {isBusy ? (
                <button
                  type="button"
                  onClick={actions.stopGeneration}
                  className="shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 text-white active:scale-90 shadow-sm transition-all cursor-pointer"
                  title="Stop response"
                >
                  <Square size={12} className="fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!state.inputText.trim()}
                  onClick={() => {
                    actions.sendMessage(state.inputText);
                    actions.setInputText('');
                  }}
                  className="shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-black text-white hover:bg-neutral-800 active:scale-90 shadow-sm transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  title="Send message"
                >
                  <Send size={14} className="stroke-[2.2]" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
