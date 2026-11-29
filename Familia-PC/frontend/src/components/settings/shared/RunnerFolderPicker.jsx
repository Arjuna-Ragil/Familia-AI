import { FolderOpen, CheckCircle2, AlertCircle } from 'lucide-react';

export default function RunnerFolderPicker({
  label,
  value = '',
  placeholder = '',
  detected = false,
  detectedLabel = '',
  pathError = '',
  emptyHint = '',
  loading = false,
  onSelectFolder,
  onPathChange,
  onVerifyPath
}) {
  const handleVerify = () => {
    if (value && onVerifyPath) {
      onVerifyPath(value);
    }
  };

  return (
    <div>
      <label className="text-xs font-medium text-gray-600 block mb-1 text-left">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onPathChange?.(e.target.value)}
          onBlur={handleVerify}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleVerify();
            }
          }}
          placeholder={placeholder}
          title={value || ''}
          className="flex-1 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono truncate"
        />
        <button
          type="button"
          onClick={onSelectFolder}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 active:scale-95 transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
        >
          <FolderOpen size={13} />
          <span>Browse</span>
        </button>
      </div>

      {detected ? (
        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-black/80 font-medium">
          <CheckCircle2 size={12} />
          <span>{detectedLabel}</span>
        </div>
      ) : pathError ? (
        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-600">
          <AlertCircle size={12} />
          <span>{pathError}</span>
        </div>
      ) : (
        <p className="mt-1 text-[11px] text-gray-400 text-left">{emptyHint}</p>
      )}
    </div>
  );
}
