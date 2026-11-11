import { Power, Camera } from 'lucide-react';

export default function GeneralSection({ isGhostMode, onQuitApp, webcamEnabled = true, onToggleWebcam }) {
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
