import { useRef, useEffect } from 'react';
import { X, FileText, ExternalLink, FolderOpen, Move } from 'lucide-react';

let lastScrollTop = null;
let wasAtBottom = true;

function formatMessageTime(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export default function ChatHistoryModal({
  chatHistory = [],
  characterName = 'Familia',
  userName = 'You',
  onClose,
  onOpenFile,
  onOpenFolder,
  standaloneWindow = false
}) {
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;

    const timer = requestAnimationFrame(() => {
      if (chatHistory.length === 0) {
        lastScrollTop = null;
        wasAtBottom = true;
        return;
      }

      if (lastScrollTop === null || wasAtBottom) {
        el.scrollTop = el.scrollHeight;
      } else {
        el.scrollTop = lastScrollTop;
      }
    });

    return () => cancelAnimationFrame(timer);
  }, [chatHistory.length]);

  const handleScroll = (e) => {
    const el = e.currentTarget;
    lastScrollTop = el.scrollTop;
    wasAtBottom = (el.scrollHeight - el.scrollTop - el.clientHeight) <= 40;
  };

  return (
    <div
      className={
        standaloneWindow
          ? 'w-screen h-screen p-1.5 flex items-center justify-center bg-transparent pointer-events-auto'
          : 'absolute top-12 left-1/2 -translate-x-1/2 bottom-36 w-7/8 max-w-md z-30 pointer-events-auto flex'
      }
    >
      <div className="w-full h-full bg-white border border-gray-200/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-gray-800">
        <div
          style={{ '--wails-draggable': 'drag' }}
          className="px-4 py-3 bg-gray-100/90 border-b border-gray-200 font-bold text-gray-800 flex justify-between items-center text-sm shrink-0 cursor-grab active:cursor-grabbing select-none"
        >
          <span className="pointer-events-none">Chat History</span>
          <div className="flex items-center gap-1" style={{ '--wails-draggable': 'no-drag' }}>
            <div
              style={{ '--wails-draggable': 'drag' }}
              className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-black/5 cursor-grab active:cursor-grabbing"
              title="Drag to move window"
            >
              <Move size={14} />
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-black/5 transition-colors cursor-pointer"
              title="Close History"
            >
              <X size={16} />
            </button>
          </div>
        </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        style={{ transform: 'translateZ(0)', willChange: 'scroll-position' }}
        className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 overscroll-contain"
      >
        {chatHistory.length === 0 ? (
          <div className="text-gray-400 text-xs italic text-center py-6">No messages yet.</div>
        ) : (
          chatHistory.map((msg, idx) => {
            const timeLabel = formatMessageTime(msg.timestamp);
            return (
            <div key={idx} className={`flex flex-col text-justify ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <span className={`text-xs font-semibold text-gray-500 mb-1 flex items-center gap-1.5 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                <span>{msg.role === 'user' ? (userName || 'You') : characterName}</span>
                {timeLabel && <span className="text-[11px] font-normal text-gray-400">{timeLabel}</span>}
              </span>
              <div
                className={`px-3 py-2 rounded-lg text-sm max-w-[90%] ${msg.role === 'user' ? 'bg-blue-500 text-white rounded-br-none' : 'bg-gray-200 text-gray-800 rounded-bl-none'
                  }`}
              >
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
                    <span className="truncate" title={msg.file.fileName}>
                      {msg.file.fileName}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onOpenFile && onOpenFile(msg.file.filePath)}
                      className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium shadow-sm transition-colors cursor-pointer"
                    >
                      <ExternalLink size={12} /> Buka
                    </button>
                    <button
                      onClick={() => onOpenFolder && onOpenFolder(msg.file.filePath)}
                      className="flex items-center gap-1 px-2 py-1 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 rounded text-xs font-medium transition-colors cursor-pointer"
                    >
                      <FolderOpen size={12} /> Folder
                    </button>
                  </div>
                </div>
              )}
            </div>
            );
          })
        )}
      </div>
    </div>
  </div>
  );
}
