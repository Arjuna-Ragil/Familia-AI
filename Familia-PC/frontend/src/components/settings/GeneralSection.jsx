import { Power, Camera, Sparkles, AlertTriangle, FolderOpen, RotateCcw, Ghost, Brain, Play, Compass } from 'lucide-react';

const PROACTIVE_INTERVAL_OPTIONS = [5, 10, 15, 30, 45, 60];

export default function GeneralSection({
  isGhostMode,
  onQuitApp,
  webcamEnabled = true,
  onToggleWebcam,
  isProactiveSupported = false,
  proactiveEnabled = false,
  proactiveIntervalMinutes = 30,
  onUpdateProactive,
  onOpenWorkspaceFolder,
  focusFolder = '',
  onResetFocusFolder,
  memoryEnabled = true,
  autoDistillMemory = false,
  memoryStatus = {},
  onUpdateMemorySettings,
  onOpenMemoryFolder,
  onDistillMemoryNow,
  onOpenOnboarding
}) {
  const {
    pendingSessions = 0,
    isDistilling = false,
    lastDistillInfo = '',
    lastError = ''
  } = memoryStatus || {};

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 text-left shadow-sm space-y-3">
      <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
        <span>General</span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-medium text-gray-800 flex flex-row gap-1.5 items-center"><Ghost size={15}/> Ghost Mode (Click-Through)</div>
          <div className="text-xs text-gray-500">Shortcut: Win + Alt + H</div>
        </div>
        <div className="text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200">
          {isGhostMode ? 'Active' : 'Inactive'}
        </div>
      </div>

      <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-3">
        <div>
          <div className="font-medium text-gray-800 flex items-center gap-1.5">
            <Camera size={15} className="text-gray-600" />
            <span>Allow Webcam Vision</span>
          </div>
          <div className="text-xs text-gray-500">Allow AI to look through your webcam when requested in conversation</div>
        </div>
        <input
          type="checkbox"
          checked={webcamEnabled}
          onChange={(e) => onToggleWebcam && onToggleWebcam(e.target.checked)}
          className="w-4 h-4 accent-black rounded cursor-pointer"
        />
      </div>

      <div className="pt-2 border-t border-gray-100 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-medium text-gray-800 flex items-center gap-1.5">
              <FolderOpen size={15} className="text-gray-600 shrink-0" />
              <span>Workspace Folder</span>
            </div>
            <div className="text-xs text-gray-500 truncate" title={focusFolder || 'Documents/Familia'}>
              {focusFolder ? `Focus: ${focusFolder}` : 'Default: Documents/Familia'}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {focusFolder && (
              <button
                type="button"
                onClick={onResetFocusFolder}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 active:scale-95 transition-all cursor-pointer"
                title="Reset focus folder back to Documents/Familia"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenWorkspaceFolder}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 active:scale-95 transition-all cursor-pointer"
              title={focusFolder ? `Open ${focusFolder}` : 'Open Documents/Familia folder'}
            >
              <FolderOpen size={13} />
              <span>Open Folder</span>
            </button>
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-gray-100 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="font-medium text-gray-800 flex items-center gap-1.5">
              <Brain size={15} className="text-gray-600" />
              <span>Enable Local Memory</span>
            </div>
            <div className="text-xs text-gray-500">
              Allow AI to read and save notes locally in Documents/Familia/memory (zero background cost)
            </div>
          </div>
          <input
            type="checkbox"
            checked={memoryEnabled}
            onChange={(e) => onUpdateMemorySettings && onUpdateMemorySettings(e.target.checked, autoDistillMemory)}
            className="w-4 h-4 accent-black rounded cursor-pointer"
          />
        </div>

        {memoryEnabled && (
          <div className="space-y-2 pl-2 border-l-2 border-gray-200">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-gray-800">Auto-Summarize Chats in Background</div>
                <div className="text-[11px] text-gray-500">
                  Automatically record and summarize past chats when idle or when the AI starts (pauses if you chat)
                </div>
              </div>
              <input
                type="checkbox"
                checked={autoDistillMemory}
                onChange={(e) => onUpdateMemorySettings && onUpdateMemorySettings(memoryEnabled, e.target.checked)}
                className="w-4 h-4 accent-black rounded cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="text-[11px] text-gray-600 font-mono">
                {isDistilling
                  ? 'Summarizing session...'
                  : `${pendingSessions} pending session${pendingSessions !== 1 ? 's' : ''}`}
              </div>
              <div className="flex items-center gap-1.5">
                {onDistillMemoryNow && (
                  <button
                    type="button"
                    onClick={onDistillMemoryNow}
                    disabled={isDistilling}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-gray-900 text-white hover:bg-black disabled:opacity-40 cursor-pointer transition-colors"
                    title="Summarize recorded sessions into permanent memory now"
                  >
                    <Play size={11} />
                    <span>{isDistilling ? 'Running...' : 'Summarize'}</span>
                  </button>
                )}
                {onOpenMemoryFolder && (
                  <button
                    type="button"
                    onClick={onOpenMemoryFolder}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 cursor-pointer transition-colors"
                    title="Open Documents/Familia/memory folder"
                  >
                    <FolderOpen size={11} />
                    <span>Folder</span>
                  </button>
                )}
              </div>
            </div>

            {lastDistillInfo && (
              <div className="text-[11px] text-emerald-700">{lastDistillInfo}</div>
            )}
            {lastError && (
              <div className="text-[11px] text-amber-700">{lastError}</div>
            )}

            {autoDistillMemory && (
              <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-snug">
                <AlertTriangle size={14} className="shrink-0 text-amber-600" />
                <span>
                  Background auto-summary uses 1 LLM request per meaningful session (very short chats are skipped at 0 tokens). Turn off if using strict paid Cloud APIs.
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {isProactiveSupported && (
        <div className="pt-2 border-t border-gray-100 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-gray-800 flex items-center gap-1.5">
                <Sparkles size={15} className="text-gray-600" />
                <span>Enable Proactive Mode</span>
              </div>
              <div className="text-xs text-gray-500">Allow AI to initiate context-aware conversations automatically (Windows only)</div>
            </div>
            <input
              type="checkbox"
              checked={proactiveEnabled}
              onChange={(e) => onUpdateProactive && onUpdateProactive(e.target.checked, proactiveIntervalMinutes)}
              className="w-4 h-4 accent-black rounded cursor-pointer"
            />
          </div>

          {proactiveEnabled && (
            <div className="flex items-center justify-between gap-3 border-l-2 border-gray-200 pl-2">
              <div>
                <div className="text-xs font-medium text-gray-700">Check Interval</div>
                <div className="text-[11px] text-gray-500">How often background context checks run</div>
              </div>
              <select
                value={proactiveIntervalMinutes}
                onChange={(e) => onUpdateProactive && onUpdateProactive(proactiveEnabled, parseInt(e.target.value, 10))}
                className="px-1.5 py-1 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black cursor-pointer"
              >
                {PROACTIVE_INTERVAL_OPTIONS.map((mins) => (
                  <option key={mins} value={mins}>
                    Every {mins} min
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-snug">
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-600" />
            <span>
              This feature runs background AI evaluations and may increase Cloud API token usage or local CPU/GPU load.
            </span>
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-3">
        <div>
          <div className="font-medium text-gray-800 flex items-center gap-1.5">
            <Compass size={15} className="text-gray-600" />
            <span>Setup Wizard</span>
          </div>
          <div className="text-xs text-gray-500">Re-run initial persona, AI brain, and voice setup</div>
        </div>
        <button
          type="button"
          onClick={onOpenOnboarding}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Compass size={13} />
          <span>Run Wizard</span>
        </button>
      </div>

      <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
        <div>
          <div className="font-medium text-gray-800">Quit Application</div>
          <div className="text-xs text-gray-500">Close all background servers and exit Familia</div>
        </div>
        <button
          type="button"
          onClick={onQuitApp}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 hover:border-red-400 active:scale-95 transition-all cursor-pointer shadow-xs"
          title="Turn off / Exit Familia"
        >
          <Power size={13} />
          <span>Exit</span>
        </button>
      </div>
    </div>
  );
}
