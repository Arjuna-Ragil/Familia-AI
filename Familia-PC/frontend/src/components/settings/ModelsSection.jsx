import { RefreshCw, Plus, Check, Trash2, Box, Image } from 'lucide-react';

export default function ModelsSection({
  avatarMode = '3d',
  onChangeAvatarMode,
  idleBrightness = 0.45,
  onIdleBrightnessChange,
  models = [],
  currentModelIndex = 0,
  onSelectModel,
  onDeleteModel,
  onReloadModels,
  triggerImport,
  images = [],
  currentImageIndex = 0,
  onSelectImage,
  onDeleteImage,
  onReloadImages,
  triggerImportImage,
  isImporting = false
}) {
  const is2D = avatarMode === '2d';
  const activeList = is2D ? images : models;
  const activeIdx = is2D ? currentImageIndex : currentModelIndex;
  const handleSelect = is2D ? onSelectImage : onSelectModel;
  const handleDelete = is2D ? onDeleteImage : onDeleteModel;
  const handleReload = is2D ? onReloadImages : onReloadModels;
  const handleImport = is2D ? triggerImportImage : triggerImport;

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2 gap-2">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
          <span>Character Appearance</span>
        </div>
        <div className="flex items-center gap-1.5">
          {handleReload && (
            <button
              type="button"
              onClick={handleReload}
              className="p-1 rounded-md text-gray-500 hover:text-black hover:bg-black/5 active:rotate-180 transition-all cursor-pointer"
              title={is2D ? 'Reload 2D images list' : 'Reload 3D models list'}
            >
              <RefreshCw size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={handleImport}
            disabled={isImporting}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-black text-white text-xs font-medium hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          >
            <Plus size={13} />
            <span>{is2D ? 'Import Image' : 'Import VRM'}</span>
          </button>
        </div>
      </div>

      <div className="flex items-center p-0.5 bg-gray-200/70 rounded-lg text-xs font-medium">
        <button
          type="button"
          onClick={() => onChangeAvatarMode?.('3d')}
          className={`flex-1 py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            !is2D
              ? 'bg-white text-black shadow-xs font-semibold'
              : 'text-gray-600 hover:text-black'
          }`}
        >
          <Box size={13} />
          <span>3D VRM</span>
          {!is2D && <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" />}
        </button>
        <button
          type="button"
          onClick={() => onChangeAvatarMode?.('2d')}
          className={`flex-1 py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            is2D
              ? 'bg-white text-black shadow-xs font-semibold'
              : 'text-gray-600 hover:text-black'
          }`}
        >
          <Image size={13} />
          <span>2D Image</span>
          {is2D && <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" />}
        </button>
      </div>

      <div className="text-xs text-gray-500 text-left">
        {is2D ? (
          <>
            2D avatars are loaded from the local <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-700">models/images/</code> directory
          </>
        ) : (
          <>
            3D models are loaded from the local <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-700">models/</code> directory.
          </>
        )}
      </div>

      {is2D && (
        <div className="p-2.5 bg-gray-50/80 border border-gray-200/80 rounded-lg space-y-1.5 text-left">
          <div className="flex justify-between items-center text-xs">
            <span className="font-medium text-gray-700">Idle Brightness (Dimmed when silent)</span>
            <span className="text-gray-500 font-mono">{Math.round((idleBrightness || 0.45) * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.15"
            max="0.95"
            step="0.05"
            value={idleBrightness}
            onChange={(e) => onIdleBrightnessChange?.(parseFloat(e.target.value))}
            className="w-full accent-black cursor-pointer"
          />
          <p className="text-[11px] text-gray-400">
            3D WebGL is disabled in 2D mode. Character lights up to 100% when speaking.
          </p>
        </div>
      )}

      {activeList.length === 0 ? (
        <div className="p-3 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-xs text-gray-500">
          {is2D ? 'No custom images in models/images/. Using default.png fallback.' : 'No custom models in folder. Using built-in default model.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {activeList.map((item, idx) => (
            <div
              key={(item.fileName || item.name) + idx}
              onClick={() => handleSelect?.(idx)}
              className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                activeIdx === idx
                  ? 'border-black bg-neutral-50 font-semibold text-black shadow-sm'
                  : 'border-gray-200 hover:border-gray-300 bg-white text-gray-700'
              }`}
            >
              <span className="truncate pr-2" title={item.name}>{item.name}</span>
              <div className="flex items-center gap-1 shrink-0">
                {activeIdx === idx && <Check size={13} className="text-black" />}
                {!item.isDefault && handleDelete && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(item.fileName || item.name + (is2D ? '.png' : '.vrm'));
                    }}
                    className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors cursor-pointer"
                    title={is2D ? 'Delete image' : 'Delete model'}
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
