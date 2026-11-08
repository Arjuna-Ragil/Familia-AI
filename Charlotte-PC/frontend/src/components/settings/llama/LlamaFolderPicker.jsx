import { FolderOpen, CheckCircle2, AlertCircle } from 'lucide-react';

export default function LlamaFolderPicker({
  llamaPath = '',
  llamaDetected = false,
  llamaPathError = '',
  llamaLoading = false,
  onSelectFolder,
  onPathChange,
  onVerifyPath
}) {
  const handlePathBlurOrEnter = () => {
    if (llamaPath && onVerifyPath) {
      onVerifyPath(llamaPath);
    }
  };

  return (
    <div>
      <label className="text-xs font-medium text-gray-600 block mb-1">
        llama.cpp folder
      </label>
      <div className="flex gap-2">
        <input
          type="text"
          value={llamaPath || ''}
          onChange={(e) => {
            if (onPathChange) onPathChange(e.target.value);
          }}
          onBlur={handlePathBlurOrEnter}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handlePathBlurOrEnter();
            }
          }}
          placeholder="Select llama.cpp folder that contains llama-server..."
          title={llamaPath || ''}
          className="flex-1 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono truncate"
        />
        <button
          type="button"
          onClick={onSelectFolder}
          disabled={llamaLoading}
          className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 active:scale-95 transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
        >
          <FolderOpen size={13} />
          <span>Browse</span>
        </button>
      </div>

      {llamaDetected ? (
        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-black/80 font-medium">
          <CheckCircle2 size={12} />
          <span>llama-server executable detected & verified</span>
        </div>
      ) : llamaPathError ? (
        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-600">
          <AlertCircle size={12} />
          <span>{llamaPathError}</span>
        </div>
      ) : (
        <p className="mt-1 text-[11px] text-gray-400">
          Select llama.cpp folder to see model configurations and server runner.
        </p>
      )}
    </div>
  );
}

