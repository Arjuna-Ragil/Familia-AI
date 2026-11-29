import { useState, useEffect } from 'react';
import { RefreshCw, Check, AlertCircle, Globe } from 'lucide-react';

export default function EndpointsSection({
  config,
  onSave,
  onTestConnection,
  testStatus = {},
  onChange
}) {
  const [searchServerUrl, setSearchServerUrl] = useState(config?.searchServerUrl || '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (config) {
      setSearchServerUrl(config.searchServerUrl || '');
    }
  }, [config?.searchServerUrl]);

  const isDirty = searchServerUrl !== (config?.searchServerUrl || '');

  const handleChange = (val) => {
    setSearchServerUrl(val);
    if (onChange) {
      onChange('searchServerUrl', val);
    }
  };

  const handleCancel = () => {
    setSearchServerUrl(config?.searchServerUrl || '');
  };

  const handleSave = async () => {
    if (!onSave) return;
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await onSave({ searchServerUrl });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      alert('Gagal menyimpan Web Search URL: ' + (err.message || err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
        <Globe size={15} className="text-gray-600" />
        <span>Web Search Endpoint</span>
      </div>

      <div>
        <div className="flex justify-between items-center mb-1">
          <label className="text-xs font-medium text-gray-600">Search Server URL (SearXNG)</label>
          <button
            type="button"
            onClick={() => onTestConnection && onTestConnection('search', searchServerUrl || '')}
            className="text-[11px] text-gray-600 hover:text-black underline cursor-pointer"
          >
            Test
          </button>
        </div>
        <input
          type="text"
          value={searchServerUrl}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="http://localhost:8082"
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
        />
        <p className="mt-1 text-[11px] text-gray-400 text-left">
          Used by <span className="font-mono text-gray-500">web_search</span>. Reading specific URLs via <span className="font-mono text-gray-500">web_fetch</span> works directly without any server.
        </p>
        {testStatus.search && (
          <div className={`mt-1 text-[11px] flex items-center gap-1 ${testStatus.search.ok ? 'text-green-600' : 'text-red-500'}`}>
            {testStatus.search.loading ? <RefreshCw size={11} className="animate-spin" /> : testStatus.search.ok ? <Check size={11} /> : <AlertCircle size={11} />}
            <span>{testStatus.search.msg || 'Checking...'}</span>
          </div>
        )}
      </div>

      {(isDirty || saveSuccess) && (
        <div className="flex items-center justify-between pt-2 border-t border-gray-100 animate-in fade-in duration-150">
          <div>
            {saveSuccess && (
              <span className="text-xs font-semibold text-green-600 flex items-center gap-1 animate-in fade-in duration-150">
                <Check size={13} />
                <span>Saved!</span>
              </span>
            )}
          </div>
          {isDirty && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancel}
                className="px-3 py-1 rounded-lg border border-gray-300 text-xs font-medium text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="px-3 py-1 rounded-lg bg-black text-white text-xs font-medium hover:bg-gray-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
