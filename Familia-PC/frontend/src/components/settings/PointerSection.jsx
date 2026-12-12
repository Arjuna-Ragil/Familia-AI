import { useEffect, useRef, useState } from 'react';
import { MousePointer2, Upload, Image as ImageIcon } from 'lucide-react';
import { onWailsEvent } from '../../utils/wails';
import CursorGraphic, { normalizeHexColor } from '../viewer/CursorGraphic';

const PRESET_COLORS = [
  '#ec4899',
  '#8b5cf6',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ffffff',
  '#111827'
];

function hexToHue(hex) {
  const clean = normalizeHexColor(hex, '#ec4899').slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 330;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

function hueToHex(hue, sat = 85, light = 60) {
  const s = sat / 100;
  const l = light / 100;
  const k = (n) => (n + hue / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

export default function PointerSection({
  pointerMode = 'default',
  pointerColor = '#ec4899',
  onSavePointerPatch
}) {
  const [mode, setMode] = useState(pointerMode === 'custom' ? 'custom' : 'default');
  const [color, setColor] = useState(normalizeHexColor(pointerColor, '#ec4899'));
  const [hexDraft, setHexDraft] = useState(normalizeHexColor(pointerColor, '#ec4899'));
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const saveTimerRef = useRef(null);

  useEffect(() => {
    setMode(pointerMode === 'custom' ? 'custom' : 'default');
  }, [pointerMode]);

  useEffect(() => {
    const normalized = normalizeHexColor(pointerColor, '#ec4899');
    setColor(normalized);
    setHexDraft(normalized);
  }, [pointerColor]);

  useEffect(() => {
    let mounted = true;
    const loadPointerState = async () => {
      try {
        if (window.go?.handlers?.SettingsHandler?.GetPointerConfig) {
          const state = await window.go.handlers.SettingsHandler.GetPointerConfig();
          if (mounted && state) {
            setCustomImageUrl(state.pointerCustomImageUrl || '');
          }
        }
      } catch (err) {
        console.warn('[PointerSection] Failed loading pointer config:', err);
      }
    };
    loadPointerState();

    const cancel = onWailsEvent('pointer_config_updated', (payload) => {
      if (!payload || typeof payload !== 'object') return;
      if (typeof payload.pointerCustomImageUrl === 'string') {
        setCustomImageUrl(payload.pointerCustomImageUrl);
      }
    });

    return () => {
      mounted = false;
      if (typeof cancel === 'function') cancel();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const persistPatch = (patch, immediate = false) => {
    if (!onSavePointerPatch) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    if (immediate) {
      onSavePointerPatch(patch).catch(() => {});
      return;
    }
    saveTimerRef.current = setTimeout(() => {
      onSavePointerPatch(patch).catch(() => {});
    }, 150);
  };

  const handleModeChange = (nextMode) => {
    setErrorMsg('');
    setMode(nextMode);
    persistPatch({ pointerMode: nextMode }, true);
  };

  const applyColor = (nextHex, immediate = false) => {
    const normalized = normalizeHexColor(nextHex, color);
    setColor(normalized);
    setHexDraft(normalized);
    persistPatch({ pointerColor: normalized }, immediate);
  };

  const handleHexInputChange = (e) => {
    const raw = e.target.value;
    setHexDraft(raw);
    const withHash = raw.startsWith('#') ? raw : `#${raw}`;
    if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
      applyColor(withHash, false);
    }
  };

  const handleHexInputBlur = () => {
    const withHash = hexDraft.startsWith('#') ? hexDraft : `#${hexDraft}`;
    if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
      applyColor(withHash, true);
    } else {
      setHexDraft(color);
    }
  };

  const handleUploadCustomImage = async () => {
    if (isImporting) return;
    setErrorMsg('');
    setIsImporting(true);
    try {
      if (window.go?.handlers?.SettingsHandler?.ImportPointerImage) {
        const res = await window.go.handlers.SettingsHandler.ImportPointerImage();
        if (res) {
          if (res.pointerMode) setMode(res.pointerMode);
          if (res.pointerCustomImageUrl) setCustomImageUrl(res.pointerCustomImageUrl);
        }
      }
    } catch (err) {
      setErrorMsg(err?.message || String(err));
    } finally {
      setIsImporting(false);
    }
  };

  const currentHue = hexToHue(color);

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2 gap-2">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
          <MousePointer2 size={16} />
          <span>Virtual Pointer</span>
        </div>
        <span className="text-[11px] text-gray-400">Hotspot: Top-Left</span>
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center p-0.5 bg-gray-200/70 rounded-lg text-xs font-medium">
        <button
          type="button"
          onClick={() => handleModeChange('default')}
          className={`flex-1 py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            mode === 'default'
              ? 'bg-white text-black shadow-xs font-semibold'
              : 'text-gray-600 hover:text-black'
          }`}
        >
          <MousePointer2 size={13} />
          <span>Default Cursor</span>
        </button>
        <button
          type="button"
          onClick={() => handleModeChange('custom')}
          className={`flex-1 py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            mode === 'custom'
              ? 'bg-white text-black shadow-xs font-semibold'
              : 'text-gray-600 hover:text-black'
          }`}
        >
          <ImageIcon size={13} />
          <span>Custom PNG</span>
        </button>
      </div>

      {/* Live Preview Stage */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-gray-600">Preview</span>
          <span className="text-[11px] text-gray-400">
            {mode === 'default' ? color.toUpperCase() : customImageUrl ? 'Custom image active' : 'No custom image yet'}
          </span>
        </div>
        <div
          className="relative h-24 rounded-lg border border-gray-200 overflow-hidden flex items-center justify-center"
          style={{
            backgroundColor: '#f3f4f6',
            backgroundImage:
              'linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0'
          }}
        >
          {mode === 'custom' && !customImageUrl ? (
            <div className="text-xs text-gray-500 flex flex-col items-center gap-1">
              <ImageIcon size={18} className="text-gray-400" />
              <span>Upload a PNG/WebP/GIF cursor below</span>
            </div>
          ) : (
            <div className="relative">
              <span
                className="absolute -left-1 -top-1 w-2 h-2 rounded-full border border-red-500/70 bg-red-500/20 pointer-events-none"
                title="Top-left pointer hotspot"
              />
              <CursorGraphic
                mode={mode}
                color={color}
                customImageUrl={customImageUrl}
                size={36}
              />
            </div>
          )}
        </div>
      </div>

      {/* Mode-specific controls */}
      {mode === 'default' ? (
        <div className="p-2.5 bg-gray-50/80 border border-gray-200/80 rounded-lg space-y-2.5 text-left">
          {/* Rainbow Color Bar */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-gray-700">Cursor Color</span>
              <span className="text-[11px] font-mono text-gray-500">{color.toUpperCase()}</span>
            </div>
            <input
              type="range"
              min="0"
              max="359"
              value={currentHue}
              onChange={(e) => applyColor(hueToHex(Number(e.target.value)), false)}
              onMouseUp={(e) => applyColor(hueToHex(Number(e.target.value)), true)}
              onTouchEnd={(e) => applyColor(hueToHex(Number(e.target.value)), true)}
              aria-label="Cursor hue slider"
              className="w-full h-2.5 rounded-full appearance-none cursor-pointer border border-gray-200 accent-neutral-700"
              style={{
                background:
                  'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)'
              }}
            />
          </div>

          {/* Native Color Picker + Hex Input + Presets */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={color}
                onChange={(e) => applyColor(e.target.value, false)}
                onBlur={(e) => applyColor(e.target.value, true)}
                aria-label="Pick exact cursor color"
                className="w-8 h-7 p-0.5 rounded border border-gray-300 bg-white cursor-pointer"
              />
              <input
                type="text"
                value={hexDraft}
                onChange={handleHexInputChange}
                onBlur={handleHexInputBlur}
                maxLength={7}
                placeholder="#ec4899"
                className="w-24 px-2 py-1 text-xs font-mono bg-white border border-gray-300 rounded-md focus:outline-none focus:border-black"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {PRESET_COLORS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyColor(preset, true)}
                  title={preset}
                  style={{ backgroundColor: preset }}
                  className={`w-5 h-5 rounded-full border transition-transform cursor-pointer hover:scale-110 ${
                    color === preset ? 'border-black ring-2 ring-black/20 scale-110' : 'border-gray-300'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 p-2.5 bg-gray-50/80 border border-gray-200/80 rounded-lg">
          <div className="text-xs text-gray-500">
            Supports PNG, WebP, GIF, SVG, or JPG (max 2 MB).
          </div>
          <button
            type="button"
            onClick={handleUploadCustomImage}
            disabled={isImporting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-black text-white text-xs font-medium hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Upload size={13} />
            <span>{isImporting ? 'Uploading...' : customImageUrl ? 'Change Image' : 'Upload Image'}</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
