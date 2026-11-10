import { useState } from 'react';
import { Cloud, Plus, Trash2, Eye, EyeOff } from 'lucide-react';

const PROVIDER_PRESETS = [
  {
    name: 'Groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModelPlaceholder: 'e.g. llama-3.3-70b-versatile'
  },
  {
    name: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModelPlaceholder: 'e.g. anthropic/claude-3.5-sonnet'
  },
  {
    name: 'Google Gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModelPlaceholder: 'e.g. gemini-1.5-flash, gemini-2.0-flash'
  },
  {
    name: 'OpenAI',
    url: 'https://api.openai.com/v1/chat/completions',
    defaultModelPlaceholder: 'e.g. gpt-4o-mini, gpt-4o'
  },
  {
    name: 'DeepSeek',
    url: 'https://api.deepseek.com/chat/completions',
    defaultModelPlaceholder: 'e.g. deepseek-chat'
  },
  {
    name: 'Other Provider',
    url: '',
    defaultModelPlaceholder: 'e.g. your-model-name'
  }
];

export default function CloudModelPresets({
  models = [],
  activeModelId = '',
  onSelectCloudModel,
  onAddCloudModel,
  onDeleteCloudModel
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('Groq');
  const [endpointUrl, setEndpointUrl] = useState(PROVIDER_PRESETS[0].url);
  const [apiKey, setApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelName, setModelName] = useState('');
  const [alias, setAlias] = useState('');

  const handleProviderChange = (providerName) => {
    setSelectedProvider(providerName);
    const found = PROVIDER_PRESETS.find(p => p.name === providerName);
    if (found && found.url) {
      setEndpointUrl(found.url);
    } else if (providerName === 'Other Provider') {
      setEndpointUrl('');
    }
  };

  const handleAddSubmit = (e) => {
    e?.preventDefault();
    const finalModel = modelName.trim();
    const finalUrl = endpointUrl.trim();
    if (!finalModel || !finalUrl) return;

    const finalAlias = alias.trim() || finalModel;
    const newModel = {
      id: `cloud-${Date.now()}`,
      alias: finalAlias,
      provider: selectedProvider,
      endpointUrl: finalUrl,
      apiKey: apiKey.trim(),
      model: finalModel
    };

    onAddCloudModel?.(newModel);

    setModelName('');
    setAlias('');
    setApiKey('');
    setShowApiKey(false);
    setSelectedProvider('Groq');
    setEndpointUrl(PROVIDER_PRESETS[0].url);
    setShowAddForm(false);
  };

  const currentPreset = PROVIDER_PRESETS.find(p => p.name === selectedProvider) || PROVIDER_PRESETS[0];

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
            <Cloud size={13} />
            <span>Cloud Model Presets</span>
          </span>
          <p className="text-[10px] text-gray-400 text-left">
            Connect Familia to cloud AI providers.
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

      {/* Add Cloud Model Form */}
      {showAddForm && (
        <form onSubmit={handleAddSubmit} className="p-2.5 border border-gray-200 bg-white/50 rounded-lg space-y-2 animate-in fade-in duration-150">
          <div className="text-[11px] font-semibold text-gray-700 flex items-center gap-1">
            <span>Add New Cloud Model</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-medium text-gray-600 block mb-0.5">
                Provider
              </label>
              <select
                value={selectedProvider}
                onChange={(e) => handleProviderChange(e.target.value)}
                className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black cursor-pointer"
              >
                {PROVIDER_PRESETS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-medium text-gray-600 block mb-0.5">
                Model Name / ID
              </label>
              <input
                type="text"
                placeholder={currentPreset.defaultModelPlaceholder}
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-black"
                required
              />
            </div>
          </div>

          {selectedProvider === 'Other Provider' && (
            <div>
              <label className="text-[10px] font-medium text-gray-600 block mb-0.5">
                Endpoint URL (OpenAI-compatible)
              </label>
              <input
                type="text"
                placeholder="https://api.your-provider.com/v1/chat/completions"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-black"
                required
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-medium text-gray-600 block mb-0.5">
                API Key
              </label>
              <div className="relative">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  placeholder="Paste your API key"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="w-full pl-2 pr-7 py-1 bg-white border border-gray-300 rounded text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-black"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer p-0.5"
                  title={showApiKey ? 'Hide API Key' : 'Show API Key'}
                >
                  {showApiKey ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-medium text-gray-600 block mb-0.5">
                Display Alias <span className="text-gray-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. My Fast Model"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
              />
            </div>
          </div>

          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-2.5 py-1 rounded text-xs text-gray-600 hover:bg-gray-200 cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded bg-black/80 hover:bg-black text-white text-xs font-medium cursor-pointer shadow-sm transition-colors"
            >
              Save Model
            </button>
          </div>
        </form>
      )}

      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
        {models.map((m) => {
          const isActive = m.id === activeModelId || (m.model === activeModelId);
          return (
            <div
              key={m.id || m.model}
              className={`p-2 rounded-lg border transition-all flex items-center justify-between ${
                isActive
                  ? 'bg-white border-black shadow-xs'
                  : 'bg-gray-100/70 border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-xs text-gray-800 truncate">
                    {m.alias || m.model}
                  </span>
                  {isActive && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-black text-white uppercase tracking-wider">
                      Active
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-gray-500 font-mono truncate" title={`${m.provider || 'Cloud'} • ${m.model}`}>
                  <span>{m.provider ? `${m.provider} • ` : ''}</span>
                  <span>{m.model}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isActive && (
                  <button
                    type="button"
                    onClick={() => onSelectCloudModel?.(m)}
                    className="px-2 py-0.5 rounded text-[11px] font-medium bg-white/70 border border-gray-400 hover:bg-white hover:border-gray-600 transition-colors cursor-pointer"
                  >
                    Choose
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteCloudModel?.(m.id || m.model)}
                  className="p-1 rounded text-gray-400 hover:text-black transition-colors cursor-pointer"
                  title={`Delete cloud model ${m.alias || m.model}`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          );
        })}

        {models.length === 0 && (
          <div className="text-center py-4 text-xs text-gray-400 italic">
            No cloud models added yet. Click "+ Add Model" to configure your first cloud AI provider.
          </div>
        )}
      </div>
    </div>
  );
}

