import { Play, Square, RefreshCw, Zap } from 'lucide-react';

function StatusBadge({ label, stateText, tone }) {
  const toneClasses =
    tone === 'active'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
      : tone === 'cloud'
        ? 'bg-gray-100 border-gray-200 text-gray-700'
        : tone === 'stopped'
          ? 'bg-gray-50 border-gray-200 text-gray-600'
          : 'bg-amber-50/70 border-amber-200 text-amber-800';

  const dotColor =
    tone === 'active'
      ? 'bg-emerald-500'
      : tone === 'cloud'
        ? 'bg-black'
        : tone === 'stopped'
          ? 'bg-gray-400'
          : 'bg-amber-500';

  return (
    <div className={`px-2.5 py-1.5 rounded-lg border text-left ${toneClasses}`}>
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider opacity-75">
        <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
        <span>{label}</span>
      </div>
      <div className="text-[11px] font-medium truncate mt-0.5">{stateText}</div>
    </div>
  );
}

export default function SystemQuickStartCard({
  config = {},
  llamaConfig = {},
  llamaStatus = {},
  llamaDetected = false,
  sttConfig = {},
  sttStatus = {},
  whisperDetected = false,
  ttsConfig = {},
  piperDetected = false,
  quickStarting = false,
  quickActionMsg = '',
  onQuickStartAll,
  onQuickStopAll
}) {
  const isLlmLocal = (config.llmProviderMode || 'local') === 'local';
  const isSttLocal = config.sttProviderMode !== 'cloud';
  const isTtsLocal = config.ttsProviderMode !== 'cloud';

  const llmRunning = Boolean(llamaStatus.isRunning);
  const sttRunning = Boolean(sttStatus.isRunning);

  const sttModelDownloaded = (sttConfig.models || []).some(
    (m) => m.fileName === sttConfig.activeModel && m.downloaded
  );
  const ttsModelDownloaded = (ttsConfig.models || []).some(
    (m) => m.fileName === ttsConfig.activeModel && m.downloaded
  );

  const llmCanStart = isLlmLocal && !llmRunning && Boolean(llamaDetected && llamaConfig.activeModel);
  const sttCanStart = isSttLocal && !sttRunning && Boolean(whisperDetected && sttModelDownloaded);
  const canStartAny = llmCanStart || sttCanStart;
  const anyLocalRunning = (isLlmLocal && llmRunning) || (isSttLocal && sttRunning);

  const llmState = !isLlmLocal
    ? { text: 'Cloud API', tone: 'cloud' }
    : llmRunning
      ? { text: `Running :${llamaStatus.port || 8080}`, tone: 'active' }
      : llamaDetected && llamaConfig.activeModel
        ? { text: 'Stopped', tone: 'stopped' }
        : { text: 'Not Set', tone: 'warn' };

  const sttState = !isSttLocal
    ? { text: 'Cloud API', tone: 'cloud' }
    : sttRunning
      ? { text: `Running :${sttStatus.port || 8085}`, tone: 'active' }
      : whisperDetected && sttModelDownloaded
        ? { text: 'Stopped', tone: 'stopped' }
        : { text: 'Not Set', tone: 'warn' };

  const ttsState = !isTtsLocal
    ? { text: 'Cloud API', tone: 'cloud' }
    : piperDetected && ttsModelDownloaded
      ? { text: 'Piper Ready', tone: 'active' }
      : { text: 'Not Set', tone: 'warn' };

  return (
    <div className="bg-white/80 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-left">
          <div className="flex items-center gap-1.5 font-semibold text-gray-800 text-xs">
            <Zap size={14} className="text-black" />
            <span>Quick Start Local AI</span>
          </div>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {quickActionMsg || 'Launch active local servers (LLM + Whisper) with one click.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {anyLocalRunning && (
            <button
              type="button"
              onClick={onQuickStopAll}
              disabled={quickStarting}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-700 border border-gray-200 hover:text-black text-xs font-medium transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Square size={11} fill="currentColor" />
              <span>Stop All</span>
            </button>
          )}

          <button
            type="button"
            onClick={onQuickStartAll}
            disabled={quickStarting || !canStartAny}
            title={
              !canStartAny
                ? anyLocalRunning
                  ? 'All ready local servers are already running'
                  : 'Configure local LLM or STT folder & model below first'
                : 'Start all ready local servers'
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black hover:bg-black/80 text-white text-xs font-medium shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-40"
          >
            {quickStarting ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
            <span>{quickStarting ? 'Starting...' : 'Start All'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <StatusBadge label="LLM" stateText={llmState.text} tone={llmState.tone} />
        <StatusBadge label="STT" stateText={sttState.text} tone={sttState.tone} />
        <StatusBadge label="TTS" stateText={ttsState.text} tone={ttsState.tone} />
      </div>
    </div>
  );
}
