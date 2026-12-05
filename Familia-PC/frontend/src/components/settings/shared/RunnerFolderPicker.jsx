import { useState } from 'react';
import { FolderOpen, CheckCircle2, AlertCircle, Download, RefreshCw } from 'lucide-react';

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
  onVerifyPath,
  engineInstaller = null
}) {
  const [showUpdater, setShowUpdater] = useState(false);
  const {
    engineOptions = [],
    engineOptionsLoading = false,
    engineOptionsError = '',
    selectedEngineOptionId = '',
    setSelectedEngineOptionId: onSelectEngineOption,
    handleDownloadEngine: onDownloadEngine,
    loadEngineOptions: onRefreshEngineOptions,
    engineDownloading = false,
    engineProgress = null
  } = engineInstaller || {};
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
          disabled={loading || engineDownloading}
          className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 active:scale-95 transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
        >
          <FolderOpen size={13} />
          <span>Browse</span>
        </button>
      </div>

      {detected ? (
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-black/80 font-medium">
          <div className="flex items-center gap-1">
            <CheckCircle2 size={12} />
            <span>{detectedLabel}</span>
          </div>
          {onDownloadEngine && (
            <button
              type="button"
              onClick={() => setShowUpdater((v) => !v)}
              className="text-[11px] text-gray-500 hover:text-black underline cursor-pointer font-normal"
            >
              {showUpdater ? 'Hide downloader' : 'Update / Reinstall'}
            </button>
          )}
        </div>
      ) : pathError ? (
        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-600">
          <AlertCircle size={12} />
          <span>{pathError}</span>
        </div>
      ) : (
        <p className="mt-1 text-[11px] text-gray-400 text-left">{emptyHint}</p>
      )}

      {onDownloadEngine && (!detected || showUpdater) && (
        <div className="mt-2 p-2.5 bg-gray-50 border border-gray-200 rounded-lg space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-gray-700">
              {detected ? 'Reinstall or switch backend' : 'Or auto-download prebuilt engine'}
            </span>
            {onRefreshEngineOptions && (
              <button
                type="button"
                onClick={() => onRefreshEngineOptions(true)}
                disabled={engineOptionsLoading || engineDownloading}
                title="Refresh available releases"
                className="text-[11px] text-gray-500 hover:text-black flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <RefreshCw size={11} className={engineOptionsLoading ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <select
              value={selectedEngineOptionId || ''}
              onChange={(e) => onSelectEngineOption?.(e.target.value)}
              disabled={engineDownloading || engineOptionsLoading || engineOptions.length === 0}
              className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black disabled:opacity-60"
            >
              {engineOptionsLoading && engineOptions.length === 0 && (
                <option value="">Checking available builds...</option>
              )}
              {!engineOptionsLoading && engineOptions.length === 0 && (
                <option value="">
                  {engineOptionsError ? 'Failed loading releases (click Refresh)' : 'No prebuilt options available'}
                </option>
              )}
              {engineOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}{opt.sizeLabel ? ` (${opt.sizeLabel})` : ''}{opt.recommended ? ' ★' : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onDownloadEngine(selectedEngineOptionId)}
              disabled={loading || engineDownloading || engineOptionsLoading || engineOptions.length === 0}
              className="px-3 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-gray-800 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download size={13} />
              <span>{engineDownloading ? 'Installing...' : 'Download Engine'}</span>
            </button>
          </div>

          {engineDownloading && engineProgress && (
            <div className="space-y-1">
              <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-black transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(4, engineProgress.progress || 0))}%` }}
                />
              </div>
              <p className="text-[11px] text-gray-600 truncate">
                {engineProgress.message || 'Downloading engine...'}
              </p>
            </div>
          )}

          {!engineDownloading && engineProgress?.stage === 'error' && engineProgress?.message && (
            <p className="text-[11px] text-red-600 text-left">{engineProgress.message}</p>
          )}
        </div>
      )}
    </div>
  );
}
