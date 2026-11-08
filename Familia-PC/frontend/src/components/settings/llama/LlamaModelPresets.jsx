import { useState } from 'react';
import { Layers, Plus, Trash2 } from 'lucide-react';

export default function LlamaModelPresets({
  models = [],
  activeModel = '',
  onSelectActiveModel,
  onAddModelPreset,
  onDeleteModelPreset
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newPresetAlias, setNewPresetAlias] = useState('');
  const [newPresetHf, setNewPresetHf] = useState('');

  const handleAddSubmit = (e) => {
    e?.preventDefault();
    if (!newPresetAlias.trim()) return;
    onAddModelPreset({
      alias: newPresetAlias.trim(),
      hf: newPresetHf.trim()
    });
    setNewPresetAlias('');
    setNewPresetHf('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
            <Layers size={13} />
            <span>Model Presets (model.ini)</span>
          </span>
          <p className="text-[10px] text-gray-400 text-left">
            Model will be automatically downloaded by llama-server when first called.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors cursor-pointer"
        >
          <Plus size={11} />
          <span>Add Model</span>
        </button>
      </div>

      {/* Add Model Preset Form */}
      {showAddForm && (
        <form onSubmit={handleAddSubmit} className="p-2.5 border rounded-lg space-y-2 animate-in fade-in duration-150">
          <div className="text-[11px] font-semibold flex items-center gap-1">
            <span>Add New Preset Model</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-medium text-gray-600 block mb-0.5">
                Model Alias / Name
              </label>
              <input
                type="text"
                placeholder="e.g. gemma-4-E4B"
                value={newPresetAlias}
                onChange={(e) => setNewPresetAlias(e.target.value)}
                className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="text-[10px] font-medium text-gray-600 block mb-0.5">
                Hugging Face Repo (hf)
              </label>
              <input
                type="text"
                placeholder="e.g. unsloth/gemma-4-E4B-it-GGUF"
                value={newPresetHf}
                onChange={(e) => setNewPresetHf(e.target.value)}
                className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-2.5 py-1 rounded text-xs text-gray-600 hover:bg-gray-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded bg-black/80 hover:bg-black text-white text-xs font-medium cursor-pointer shadow-sm"
            >
              Save Preset
            </button>
          </div>
        </form>
      )}

      {/* Presets Cards */}
      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
        {models.map((m) => {
          const isActive = m.alias === activeModel;
          return (
            <div
              key={m.alias}
              className={`p-2 rounded-lg border transition-all flex items-center justify-between ${
                isActive
                  ? 'bg-white border shadow-xs'
                  : 'bg-gray-200 border-gray-300 hover:border-gray-300'
              }`}
            >
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-xs text-gray-800 truncate">
                    {m.alias}
                  </span>
                  {isActive && (
                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-black text-white uppercase tracking-wider">
                      Active
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-gray-500 font-mono truncate" title={m.hf || m.model}>
                  {m.hf ? `hf: ${m.hf}` : m.model ? `model: ${m.model}` : ''}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isActive && (
                  <button
                    type="button"
                    onClick={() => onSelectActiveModel(m.alias)}
                    className="px-2 py-0.5 rounded text-[11px] font-medium bg-white/70 border border-gray-400 hover:bg-white hover:border-gray-600 transition-colors cursor-pointer"
                  >
                    Choose
                  </button>
                )}
                {models.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteModelPreset(m.alias)}
                    className="p-1 rounded text-gray-400 hover:text-black transition-colors cursor-pointer"
                    title={`Delete preset ${m.alias}`}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {models.length === 0 && (
          <div className="text-center py-3 text-xs text-gray-400 italic">
            No model preset in model.ini.
          </div>
        )}
      </div>
    </div>
  );
}

