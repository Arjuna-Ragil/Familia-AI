import ModelPresetActions from '../shared/ModelPresetActions';

export default function PiperModelPresets({
  models = [],
  activeModel = '',
  ttsLoading = false,
  downloadingModel = '',
  onSelectActiveModel,
  onDownloadModel,
  onDeleteModel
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
                <ModelPresetActions
                  fileName={m.fileName}
                  downloaded={m.downloaded}
                  isSelected={isSelected}
                  busy={ttsLoading}
                  downloadBlocked={Boolean(downloadingModel)}
                  deleteDisabled={Boolean(downloadingModel)}
                  deleteTitle="Delete downloaded Piper voice"
                  onSelect={onSelectActiveModel}
                  onDownload={onDownloadModel}
                  onDelete={onDeleteModel}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
