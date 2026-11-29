import { Download } from 'lucide-react';

export default function PiperModelPresets({
  models = [],
  activeModel = '',
  ttsLoading = false,
  downloadingModel = '',
  onSelectActiveModel,
  onDownloadModel
}) {
  return (
    <div className="space-y-1.5 text-left">
      <div className="text-xs font-medium text-gray-600">Piper Voices</div>
      <div className="space-y-1.5">
        {models.map((m) => {
          const isSelected = activeModel === m.fileName;
          return (
            <div
              key={m.fileName}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                isSelected
                  ? 'bg-white border-black shadow-xs'
                  : 'bg-white/80 border-gray-200'
              }`}
            >
              <div className="min-w-0">
                <div className="font-medium text-gray-800 truncate">{m.name}</div>
                <div className="text-[10px] text-gray-500 font-mono truncate">{m.fileName}</div>
                {m.note && (
                  <div className="text-[10px] text-gray-500 truncate">{m.note}</div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {m.downloaded ? (
                  <button
                    type="button"
                    onClick={() => onSelectActiveModel?.(m.fileName)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-black text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {isSelected ? 'Selected' : 'Use'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDownloadModel?.(m.fileName)}
                    disabled={ttsLoading || Boolean(downloadingModel)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-gray-900 text-white hover:bg-black disabled:opacity-40 cursor-pointer"
                  >
                    <Download size={11} />
                    <span>Download</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
