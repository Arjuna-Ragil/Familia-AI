import { useEffect, useRef, useState } from 'react';
import { onWailsEvent } from '../../utils/wails';
import CursorGraphic from './CursorGraphic';

const DEFAULT_POINTER_CONFIG = {
  pointerMode: 'default',
  pointerColor: '#ec4899',
  pointerCustomImageUrl: ''
};

export default function VirtualPointerOverlay() {
  const [pointer, setPointer] = useState(null);
  const [pointerConfig, setPointerConfig] = useState(DEFAULT_POINTER_CONFIG);
  const hideTimerRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const loadPointerConfig = async () => {
      try {
        if (window.go?.handlers?.SettingsHandler?.GetPointerConfig) {
          const cfg = await window.go.handlers.SettingsHandler.GetPointerConfig();
          if (mounted && cfg) {
            setPointerConfig({
              pointerMode: cfg.pointerMode || 'default',
              pointerColor: cfg.pointerColor || '#ec4899',
              pointerCustomImageUrl: cfg.pointerCustomImageUrl || ''
            });
          }
        }
      } catch (err) {
        console.warn('[VirtualPointer] Failed to load pointer config:', err);
      }
    };
    loadPointerConfig();

    const cancelConfig = onWailsEvent('pointer_config_updated', (payload) => {
      if (!payload || typeof payload !== 'object') return;
      setPointerConfig({
        pointerMode: payload.pointerMode || 'default',
        pointerColor: payload.pointerColor || '#ec4899',
        pointerCustomImageUrl: payload.pointerCustomImageUrl || ''
      });
    });

    const cancelPointer = onWailsEvent('virtual_pointer', (payload) => {
      if (!payload || typeof payload.normX !== 'number' || typeof payload.normY !== 'number') return;

      const normX = Math.max(0.0, Math.min(0.99, payload.normX));
      const normY = Math.max(0.0, Math.min(0.99, payload.normY));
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
      mounted = false;
      if (typeof cancelConfig === 'function') cancelConfig();
      if (typeof cancelPointer === 'function') cancelPointer();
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
        className="absolute"
      >
        <CursorGraphic
          mode={pointerConfig.pointerMode}
          color={pointerConfig.pointerColor}
          customImageUrl={pointerConfig.pointerCustomImageUrl}
          size={28}
        />

        {pointer.label && (
          <div
            style={{ borderColor: pointerConfig.pointerMode === 'default' ? pointerConfig.pointerColor : 'rgba(255,255,255,0.35)' }}
            className={`absolute whitespace-nowrap px-2.5 py-1 rounded-lg bg-gray-900/85 text-white text-xs font-medium border shadow-lg ${
              isNearRight ? 'right-7' : 'left-6'
            } ${isNearBottom ? 'bottom-7' : 'top-5'}`}
          >
            {pointer.label}
          </div>
        )}
      </div>
    </div>
  );
}
