import { useState } from 'react';
import { Play, Square, RefreshCw, Check, Terminal } from 'lucide-react';

export default function LlamaServerControls({
  isRunning = false,
  llamaLoading = false,
  llamaActionMsg = '',
  port = 8080,
  activeModel = '',
  recentLogs = [],
  onStartServer,
  onStopServer
}) {
  const [showLogs, setShowLogs] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-gray-50/80 border border-gray-200/80 rounded-lg">
        <div className="flex items-center gap-2">
          {isRunning ? (
            <button
              type="button"
              onClick={onStopServer}
              disabled={llamaLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-500 border border-gray-200 hover:text-black text-xs font-medium shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {llamaLoading ? <RefreshCw size={12} className="animate-spin" /> : <Square size={12} fill="currentColor" />}
              <span>Stop llama-server</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartServer}
              disabled={llamaLoading || !activeModel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black hover:bg-black/70 hover:border-gray-600 text-white text-xs font-medium shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {llamaLoading ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
              <span>Start llama-server</span>
            </button>
          )}

          {llamaActionMsg && (
            <span className="text-[11px] text-gray-500 font-medium flex items-center gap-1">
              <span>{llamaActionMsg}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[11px] text-gray-500 font-mono">
            Port: {port || 8080}
          </span>
          <button
            type="button"
            onClick={() => setShowLogs(!showLogs)}
            className="flex items-center gap-1 text-[11px] text-gray-600 hover:text-black cursor-pointer underline"
          >
            <Terminal size={11} />
            <span>{showLogs ? 'Close Log' : 'Show Log'}</span>
          </button>
        </div>
      </div>

      {showLogs && (
        <div className="bg-neutral-900 border border-neutral-800 text-neutral-300 font-mono text-[10px] p-2.5 rounded-lg max-h-36 overflow-y-auto space-y-0.5 select-text">
          <div className="text-neutral-500 border-b border-neutral-800 pb-1 mb-1 font-sans text-[10px] flex justify-between">
            <span>Output Console llama-server (last 50 lines)</span>
            <span>Port {port || 8080}</span>
          </div>
          {recentLogs && recentLogs.length > 0 ? (
            recentLogs.map((log, idx) => (
              <div key={idx} className="leading-tight break-all text-left">
                {log}
              </div>
            ))
          ) : (
            <div className="text-neutral-500 italic">No output log from server</div>
          )}
        </div>
      )}
    </>
  );
}

