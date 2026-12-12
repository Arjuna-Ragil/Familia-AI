import { useEffect, useRef, useState } from 'react';
import { onWailsEvent } from '../../utils/wails';

export default function VirtualPointerOverlay() {
  const [pointer, setPointer] = useState(null);
  const hideTimerRef = useRef(null);

  useEffect(() => {
    const cancel = onWailsEvent('virtual_pointer', (payload) => {
      if (!payload || typeof payload.normX !== 'number' || typeof payload.normY !== 'number') return;

      const normX = Math.max(0.01, Math.min(0.99, payload.normX));
      const normY = Math.max(0.01, Math.min(0.99, payload.normY));
      const label = typeof payload.label === 'string' ? payload.label.trim() : '';
      const durationMs = Math.max(2000, Math.min(120000, Number(payload.durationMs) || 60000));

      setPointer({ normX, normY, label });

      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = setTimeout(() => {
        setPointer(null);
      }, durationMs);
    });

    return () => {
      if (typeof cancel === 'function') cancel();
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (!pointer) return null;

  const isNearRight = pointer.normX > 0.78;
  const isNearBottom = pointer.normY > 0.85;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none select-none overflow-hidden">
      <div
        style={{
          left: `${pointer.normX * 100}%`,
          top: `${pointer.normY * 100}%`,
          transition: 'left 450ms cubic-bezier(0.22, 1, 0.36, 1), top 450ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center"
      >
        <div className="w-4 h-4 rounded-full bg-pink-500 border-2 border-white shadow-[0_2px_10px_rgba(236,72,153,0.75)]" />

        {pointer.label && (
          <div
            className={`absolute whitespace-nowrap px-2.5 py-1 rounded-lg bg-gray-900/85 text-white text-xs font-medium border border-pink-400/50 shadow-lg ${
              isNearRight ? 'right-6' : 'left-6'
            } ${isNearBottom ? 'bottom-4' : 'top-1/2 -translate-y-1/2'}`}
          >
            {pointer.label}
          </div>
        )}
      </div>
    </div>
  );
}
