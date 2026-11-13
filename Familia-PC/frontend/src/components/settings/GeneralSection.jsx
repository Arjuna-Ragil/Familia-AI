import { useState } from 'react';
import { Power, Camera, Sparkles, AlertTriangle, Play } from 'lucide-react';

const PROACTIVE_INTERVAL_OPTIONS = [5, 10, 15, 30, 45, 60];

export default function GeneralSection({
  isGhostMode,
  onQuitApp,
  webcamEnabled = true,
  onToggleWebcam,
  isProactiveSupported = false,
  proactiveEnabled = false,
  proactiveIntervalMinutes = 30,
  onUpdateProactive
}) {
  const [isTestingProactive, setIsTestingProactive] = useState(false);
  const [proactiveTestResult, setProactiveTestResult] = useState('');

  const handleTestProactiveNow = async () => {
    if (!window.go?.handlers?.ProactiveHandler?.TriggerProactiveCheckNow || isTestingProactive) return;
    setIsTestingProactive(true);
    setProactiveTestResult('Running proactive evaluation...');
    try {
      const res = await window.go.handlers.ProactiveHandler.TriggerProactiveCheckNow();
      setProactiveTestResult(res || 'Done');
    } catch (err) {
      setProactiveTestResult(`Error: ${err?.message || err}`);
    } finally {
      setIsTestingProactive(false);
    }
  };
  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 text-left shadow-sm space-y-3">
      <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
        <span>General</span>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <div className="font-medium text-gray-800">Ghost Mode (Click-Through)</div>
          <div className="text-xs text-gray-500">Shortcut: Win + Alt + H</div>
        </div>
        <div className="text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200">
          {isGhostMode ? 'Active' : 'Inactive'}
        </div>
      </div>

      <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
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

      {isProactiveSupported && (
        <div className="pt-2 border-t border-gray-100 space-y-2.5">
          <div className="flex items-center justify-between">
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
            <div className="space-y-2.5 pl-1">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-gray-700">Check Interval</div>
                  <div className="text-[11px] text-gray-500">How often background context checks run</div>
                </div>
                <select
                  value={proactiveIntervalMinutes}
                  onChange={(e) => onUpdateProactive && onUpdateProactive(proactiveEnabled, parseInt(e.target.value, 10))}
                  className="px-2.5 py-1 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black cursor-pointer"
                >
                  {PROACTIVE_INTERVAL_OPTIONS.map((mins) => (
                    <option key={mins} value={mins}>
                      Every {mins} min
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-gray-700">Manual Check (Testing)</div>
                  <div className="text-[11px] text-gray-500">Run gatekeeper and proactive LLM check now</div>
                </div>
                <button
                  type="button"
                  onClick={handleTestProactiveNow}
                  disabled={isTestingProactive}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Play size={11} />
                  <span>{isTestingProactive ? 'Checking...' : 'Test Proactive Now'}</span>
                </button>
              </div>

              {proactiveTestResult && (
                <div className="text-[11px] text-gray-600 bg-gray-100/80 border border-gray-200 rounded-lg px-2.5 py-1.5 break-words">
                  {proactiveTestResult}
                </div>
              )}
            </div>
          )}

          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-snug">
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-600" />
            <span>
              This feature runs background AI evaluations and may increase Cloud API token usage or local CPU/GPU load.
            </span>
          </div>
        </div>
      )}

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
