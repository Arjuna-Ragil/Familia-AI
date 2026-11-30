import { useState, useEffect, useRef } from 'react';
import { Download, Trash2 } from 'lucide-react';

/** Shared row action buttons (Use/Selected, 2-step Delete, or Download) for local model presets. */
export default function ModelPresetActions({
  fileName,
  downloaded = false,
  isSelected = false,
  busy = false,
  downloadBlocked = false,
  deleteDisabled = false,
  deleteTitle = 'Delete downloaded model',
  onSelect,
  onDownload,
  onDelete
}) {
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!downloaded || busy || deleteDisabled) {
      setConfirming(false);
    }
  }, [downloaded, busy, deleteDisabled]);

  const handleTrashClick = () => {
    if (busy || deleteDisabled || !onDelete) return;
    if (!confirming) {
      setConfirming(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setConfirming(false), 3000);
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    setConfirming(false);
    onDelete(fileName);
  };

  if (!downloaded) {
    return (
      <button
        type="button"
        onClick={() => onDownload?.(fileName)}
        disabled={busy || downloadBlocked}
        className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-gray-900 text-white hover:bg-black disabled:opacity-40 cursor-pointer"
      >
        <Download size={11} />
        <span>Download</span>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onSelect?.(fileName)}
        className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
          isSelected
            ? 'bg-black text-white'
            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
        }`}
      >
        {isSelected ? 'Selected' : 'Use'}
      </button>
      {onDelete && (
        <button
          type="button"
          onClick={handleTrashClick}
          disabled={busy || deleteDisabled}
          title={confirming ? 'Click again to confirm delete' : deleteTitle}
          className={`flex items-center justify-center rounded-md text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
            confirming
              ? 'px-2 py-1 bg-red-600 text-white hover:bg-red-700'
              : 'p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50'
          }`}
        >
          {confirming ? 'Delete?' : <Trash2 size={13} />}
        </button>
      )}
    </div>
  );
}
