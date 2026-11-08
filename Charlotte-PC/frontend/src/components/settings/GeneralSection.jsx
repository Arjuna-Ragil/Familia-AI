import { Sliders } from 'lucide-react';

export default function GeneralSection({ isGhostMode }) {
  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
        <Sliders size={15} />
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
    </div>
  );
}

