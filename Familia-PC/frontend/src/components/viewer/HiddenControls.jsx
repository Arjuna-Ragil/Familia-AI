import { Move, EyeOff } from 'lucide-react';

export default function HiddenControls({ onUnhide }) {
  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 px-2 py-1 rounded-full bg-white/30 hover:bg-white/85 text-gray-800 backdrop-blur-md opacity-30 hover:opacity-100 transition-all shadow-md border border-white/40 flex items-center gap-1.5 pointer-events-auto">
      <div
        style={{ "--wails-draggable": "drag" }}
        className="p-1.5 rounded-full text-gray-700 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-grab active:cursor-grabbing"
        title="Drag to move window"
      >
        <Move size={16} />
      </div>

      <button
        onClick={onUnhide}
        className="p-1.5 rounded-full text-gray-700 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
        title="Show UI"
      >
        <EyeOff size={16} />
      </button>
    </div>
  );
}

