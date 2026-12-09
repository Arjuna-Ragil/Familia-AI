import { Move, EyeOff } from 'lucide-react';

export default function HiddenControls({ onUnhide, avatarMode = '3d' }) {
  return (
    <div
      data-interactive-ui="true"
      className="fixed left-3 top-1/2 -translate-y-1/2 z-30 p-1.5 rounded-2xl bg-white/40 hover:bg-white/85 text-gray-800 backdrop-blur-md opacity-40 hover:opacity-100 transition-all shadow-md border border-white/40 flex flex-col items-center gap-1 pointer-events-auto"
    >
      {avatarMode === '2d' && (
        <div
          style={{ '--wails-draggable': 'drag' }}
          className="p-2 rounded-xl text-gray-700 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-grab active:cursor-grabbing"
          title="Drag to move window"
        >
          <Move size={15} />
        </div>
      )}

      <button
        type="button"
        onClick={onUnhide}
        className="p-2 rounded-xl text-gray-700 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
        title="Show Action Bar"
      >
        <EyeOff size={15} />
      </button>
    </div>
  );
}
