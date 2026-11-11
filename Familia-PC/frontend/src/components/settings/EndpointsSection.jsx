import { useState, useEffect } from 'react';
import { RefreshCw, Check, AlertCircle } from 'lucide-react';

export default function EndpointsSection({
  config,
  onSave,
  onTestConnection,
  testStatus = {},
  onChange
}) {
  const isCloud = config?.llmProviderMode === 'cloud';

  const [draft, setDraft] = useState({
    baseServerUrl: config?.baseServerUrl || '',
    llmServerUrl: config?.llmServerUrl || '',
    llmModel: config?.llmModel || '',
    searchServerUrl: config?.searchServerUrl || ''
  });

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (config) {
      setDraft({
        baseServerUrl: config.baseServerUrl || '',
        llmServerUrl: config.llmServerUrl || '',
        llmModel: config.llmModel || '',
        searchServerUrl: config.searchServerUrl || ''
      });
    }
  }, [config?.baseServerUrl, config?.llmServerUrl, config?.llmModel, config?.searchServerUrl]);

  const isDirty = (
    draft.baseServerUrl !== (config?.baseServerUrl || '') ||
    draft.llmServerUrl !== (config?.llmServerUrl || '') ||
    draft.llmModel !== (config?.llmModel || '') ||
    draft.searchServerUrl !== (config?.searchServerUrl || '')
  );

  const handleChange = (field, val) => {
    setDraft(prev => ({
      ...prev,
      [field]: val
    }));
    if (onChange) {
      onChange(field, val);
    }
  };

  const handleCancel = () => {
    setDraft({
      baseServerUrl: config?.baseServerUrl || '',
      llmServerUrl: config?.llmServerUrl || '',
      llmModel: config?.llmModel || '',
      searchServerUrl: config?.searchServerUrl || ''
    });
  };

  const handleSave = async () => {
    if (!onSave) return;
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await onSave(draft);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      alert('Gagal menyimpan endpoints: ' + (err.message || err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
        <span>System Endpoints</span>
      </div>

      <div>
        <div className="flex justify-between items-center mb-1">
          <label className="text-xs font-medium text-gray-600">Base Server URL (Familia / Memory / Word)</label>
          <button
            type="button"
            onClick={() => {
              const base = (draft.baseServerUrl || '').trim().replace(/\/+$/, '');
              if (onTestConnection && base) {
                onTestConnection('base', base + '/api/ping');
              }
            }}
            className="text-[11px] text-gray-600 hover:text-black underline cursor-pointer"
          >
            Test
          </button>
        </div>
        <input
          type="text"
          value={draft.baseServerUrl}
          onChange={(e) => handleChange('baseServerUrl', e.target.value)}
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
        />
        {testStatus.base && (
          <div className={`mt-1 text-[11px] flex items-center gap-1 ${testStatus.base.ok ? 'text-green-600' : 'text-red-500'}`}>
            {testStatus.base.loading ? <RefreshCw size={11} className="animate-spin" /> : testStatus.base.ok ? <Check size={11} /> : <AlertCircle size={11} />}
            <span>{testStatus.base.msg || 'Checking...'}</span>
          </div>
        )}
      </div>

      <div className={isCloud ? 'opacity-40 select-none' : ''}>
        <div className="flex justify-between items-center mb-1">
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-medium text-gray-600">Local LLM Server URL</label>
            {isCloud && (
              <span className="text-[10px] text-gray-500 italic">(Deactivated — Cloud AI is active)</span>
            )}
          </div>
          {!isCloud && (
            <button
              type="button"
              onClick={() => onTestConnection && onTestConnection('llm', (draft.llmServerUrl || '').replace(/\/chat\/completions.*/, ''))}
              className="text-[11px] text-gray-600 hover:text-black underline cursor-pointer"
            >
              Test
            </button>
          )}
        </div>
        <input
          type="text"
          disabled={isCloud}
          value={draft.llmServerUrl}
          onChange={(e) => handleChange('llmServerUrl', e.target.value)}
          className={`w-full px-2.5 py-1.5 border rounded-lg text-xs font-mono transition-colors ${
            isCloud
              ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
              : 'bg-white border-gray-300 text-gray-800 focus:outline-none focus:ring-1 focus:ring-black'
          }`}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className={isCloud ? 'opacity-40 select-none' : ''}>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-medium text-gray-600">LLM Model Name</label>
            {isCloud && (
              <span className="text-[9px] text-gray-500 italic">(Cloud managed)</span>
            )}
          </div>
          <input
            type="text"
            disabled={isCloud}
            value={draft.llmModel}
            onChange={(e) => handleChange('llmModel', e.target.value)}
            className={`w-full px-2.5 py-1.5 border rounded-lg text-xs font-mono transition-colors ${
              isCloud
                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                : 'bg-white border-gray-300 text-gray-800 focus:outline-none focus:ring-1 focus:ring-black'
            }`}
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="text-xs font-medium text-gray-600">Search Server URL</label>
            <button
              type="button"
              onClick={() => onTestConnection && onTestConnection('search', (draft.searchServerUrl || ''))}
              className="text-[11px] text-gray-600 hover:text-black underline cursor-pointer"
            >
              Test
            </button>
          </div>
          <input
            type="text"
            value={draft.searchServerUrl}
            onChange={(e) => handleChange('searchServerUrl', e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
          />
          {testStatus.search && (
            <div className={`mt-1 text-[11px] flex items-center gap-1 ${testStatus.search.ok ? 'text-green-600' : 'text-red-500'}`}>
              {testStatus.search.loading ? <RefreshCw size={11} className="animate-spin" /> : testStatus.search.ok ? <Check size={11} /> : <AlertCircle size={11} />}
              <span>{testStatus.search.msg || 'Checking...'}</span>
            </div>
          )}
        </div>
      </div>

      {(isDirty || saveSuccess) && (
        <div className="flex items-center justify-between pt-2 border-t border-gray-100 animate-in fade-in duration-150">
          <div>
            {saveSuccess && (
              <span className="text-xs font-semibold text-green-600 flex items-center gap-1 animate-in fade-in duration-150">
                <Check size={13} />
                <span>Endpoints saved</span>
              </span>
            )}
          </div>
          {isDirty && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancel}
                disabled={isSaving}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-3.5 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
              >
                {isSaving && <RefreshCw size={12} className="animate-spin" />}
                <span>Save</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
