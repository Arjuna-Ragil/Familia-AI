import { Box, RefreshCw, Plus, Check, Trash2 } from 'lucide-react';

export default function ModelsSection({
  models = [],
  currentModelIndex = 0,
  onSelectModel,
  onDeleteModel,
  onReloadModels,
  triggerImport,
  isImporting = false
}) {
  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
          <Box size={15} />
          <span>3D Models</span>
        </div>
        <div className="flex items-center gap-1.5">
          {onReloadModels && (
            <button
              type="button"
              onClick={onReloadModels}
              className="p-1 rounded-md text-gray-500 hover:text-black hover:bg-black/5 active:rotate-180 transition-all cursor-pointer"
              title="Reload models list"
            >
              <RefreshCw size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={triggerImport}
            disabled={isImporting}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-black text-white text-xs font-medium hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          >
            <Plus size={13} />
            <span>Import VRM</span>
          </button>
        </div>
      </div>

      <div className="text-xs text-gray-500">
        Models are loaded from the local <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-700">models/</code> directory.
      </div>

      {models.length === 0 ? (
        <div className="p-3 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-xs text-gray-500">
          No custom models in folder. Using built-in default model.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {models.map((model, idx) => (
            <div
              key={model.name + idx}
              onClick={() => onSelectModel && onSelectModel(idx)}
              className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                currentModelIndex === idx
                  ? 'border-black bg-neutral-50 font-semibold text-black shadow-sm'
                  : 'border-gray-200 hover:border-gray-300 bg-white text-gray-700'
              }`}
            >
              <span className="truncate pr-2" title={model.name}>{model.name}</span>
              <div className="flex items-center gap-1 shrink-0">
                {currentModelIndex === idx && <Check size={13} className="text-black" />}
                {!model.isDefault && onDeleteModel && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteModel(model.fileName || model.name + '.vrm');
                    }}
                    className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors"
                    title="Delete model"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

