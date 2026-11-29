import { Play, RefreshCw } from 'lucide-react';

export default function PiperVoiceControls({
  isTestingTts = false,
  ttsLoading = false,
  canTestLocal = false,
  ttsActionMsg = '',
  downloadingModel = '',
  downloadProgress = 0,
  modelDownloaded = false,
  speakerCount = 1,
  speakerOptions = [],
  ttsSid = 0,
  onTestVoice,
  onSpeakerChange
}) {
  return (
    <div className="flex flex-col justify-between gap-2 p-2.5 bg-gray-50/80 border border-gray-200/80 rounded-lg">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onTestVoice?.()}
            disabled={isTestingTts || ttsLoading || !canTestLocal}
            title={!canTestLocal ? 'Download or select an existing .onnx voice first' : ''}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black hover:bg-black/75 text-white text-xs font-medium shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
          >
            {isTestingTts ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
            <span>Test Voice</span>
          </button>

          {ttsActionMsg && (
            <span className="text-[11px] text-gray-600 font-medium">{ttsActionMsg}</span>
          )}
        </div>

        <span className="text-[11px] text-gray-500">On-demand CLI (0 MB idle RAM)</span>
      </div>

      {downloadingModel && (
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-gray-600 font-mono">
            <span>Downloading {downloadingModel}</span>
            <span>{downloadProgress || 0}%</span>
          </div>
          <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-black transition-all duration-200"
              style={{ width: `${downloadProgress || 0}%` }}
            />
          </div>
        </div>
      )}

      {modelDownloaded && (
        <div className="pt-1 border-t border-gray-200/70 flex items-center justify-between gap-2 text-left">
          {speakerCount > 1 ? (
            <>
              <div className="text-[11px] text-gray-600">
                <span className="font-medium text-gray-800">Speaker ID</span>{' '}
                <span className="text-gray-500">(0–{speakerCount - 1}, {speakerCount} voices)</span>
              </div>
              <div className="flex items-center gap-1.5">
                {speakerOptions.length > 0 && (
                  <select
                    value={ttsSid ?? 0}
                    onChange={(e) => onSpeakerChange?.(e.target.value)}
                    className="px-2 py-1 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black max-w-32.5"
                  >
                    {speakerOptions.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        #{sp.id} ({sp.name})
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="number"
                  min="0"
                  max={speakerCount - 1}
                  value={ttsSid ?? 0}
                  onChange={(e) => onSpeakerChange?.(e.target.value)}
                  className="w-16 px-2 py-1 bg-white border border-gray-300 rounded-lg text-xs font-mono text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
            </>
          ) : (
            <div className="text-[11px] text-gray-500">
              Single-speaker voice selected (Speaker ID flag omitted automatically).
            </div>
          )}
        </div>
      )}
    </div>
  );
}
