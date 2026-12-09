import { useState } from 'react';
import { FolderOpen, CheckCircle2, AlertCircle, Download, ExternalLink } from 'lucide-react';
import { BrowserOpenURL } from '../../../../wailsjs/runtime/runtime';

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
    mode = '',
    releasesUrl = '',
    hint = '',
    steps = [],
    engineOptions = [],
    selectedEngineOptionId = '',
    setSelectedEngineOptionId: onSelectEngineOption,
    handleDownloadEngine: onDownloadEngine,
    engineDownloading = false,
    engineProgress = null
  } = engineInstaller || {};

  const hasInstallerPanel =
    (mode === 'download' && engineOptions.length > 0 && Boolean(onDownloadEngine)) ||
    (mode === 'manual' && Boolean(releasesUrl));

  const handleVerify = () => {
    if (value && onVerifyPath) {
      onVerifyPath(value);
    }
  };

  const handleOpenReleases = () => {
    if (!releasesUrl) return;
    if (typeof BrowserOpenURL === 'function') {
      BrowserOpenURL(releasesUrl);
    } else if (window.runtime?.BrowserOpenURL) {
      window.runtime.BrowserOpenURL(releasesUrl);
    } else {
      window.open(releasesUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const singleOption = engineOptions.length === 1 ? engineOptions[0] : null;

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
          {hasInstallerPanel && (
            <button
              type="button"
              onClick={() => setShowUpdater((v) => !v)}
              className="text-[11px] text-gray-500 hover:text-black underline cursor-pointer font-normal"
            >
              {showUpdater
                ? 'Hide'
                : mode === 'download'
                  ? 'Reinstall'
                  : 'Download'}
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

      {hasInstallerPanel && (!detected || showUpdater) && (
        <div className="mt-2 p-2.5 bg-gray-50 border border-gray-200 rounded-lg space-y-2">
          {mode === 'manual' ? (
            <div className="flex items-start justify-between gap-3">
              {steps.length > 0 ? (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-gray-600 text-left leading-relaxed">
                  {steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-gray-600 text-left leading-relaxed">
                  {hint}
                </p>
              )}
              <button
                type="button"
                onClick={handleOpenReleases}
                className="px-3 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-gray-800 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <ExternalLink size={12} />
                <span>Releases</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                {singleOption ? (
                  <div className="text-left min-w-0">
                    <p className="text-[11px] font-medium text-gray-800 truncate">
                      {singleOption.label}
                    </p>
                    {hint && (
                      <p className="text-[11px] text-gray-500 text-left leading-snug mt-0.5">
                        {hint}
                      </p>
                    )}
                  </div>
                ) : (
                  <select
                    value={selectedEngineOptionId || ''}
                    onChange={(e) => onSelectEngineOption?.(e.target.value)}
                    disabled={engineDownloading}
                    className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black disabled:opacity-60"
                  >
                    {engineOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}{opt.sizeLabel ? ` (${opt.sizeLabel})` : ''}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => onDownloadEngine(selectedEngineOptionId)}
                  disabled={loading || engineDownloading}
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
            </>
          )}
        </div>
      )}
    </div>
  );
}
