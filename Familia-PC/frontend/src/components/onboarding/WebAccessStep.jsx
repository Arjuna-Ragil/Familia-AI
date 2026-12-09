import { Globe, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export default function WebAccessStep({
  searchServerUrl = '',
  onChangeUrl,
  testState = null,
  onTestConnection
}) {
  return (
    <div className="space-y-4 text-left animate-in fade-in duration-150">
      <div>
        <div className="flex items-center gap-2">
          <Globe size={18} className="text-gray-700" />
          <h3 className="text-lg font-semibold text-gray-900">
            Web Access (Optional)
          </h3>
        </div>
        <p className="text-xs text-gray-500 mt-1 leading-relaxed">
          Connect a SearXNG instance if you want your Familia to search the web for up-to-date info. You can skip this for now and still chat normally.
        </p>
      </div>

      <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-xl space-y-2.5">
        <label className="text-xs font-medium text-gray-700 block">
          Search Server URL (SearXNG)
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={searchServerUrl}
            onChange={(e) => onChangeUrl(e.target.value)}
            placeholder="http://localhost:8082"
            className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
          />
          <button
            type="button"
            onClick={onTestConnection}
            disabled={testState?.loading}
            className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-800 hover:bg-gray-100 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            {testState?.loading && <Loader2 size={13} className="animate-spin" />}
            <span>Test Connection</span>
          </button>
        </div>

        {testState && !testState.loading && (
          <div
            className={`flex items-center gap-1.5 text-xs ${
              testState.ok ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {testState.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
            <span>{testState.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
