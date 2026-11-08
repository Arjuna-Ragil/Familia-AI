import { Server, RefreshCw, Check, AlertCircle } from 'lucide-react';

export default function EndpointsSection({
  config,
  onChange,
  onTestConnection,
  testStatus = {}
}) {
  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
        <Server size={15} />
        <span>System Endpoints</span>
      </div>

      <div>
        <div className="flex justify-between items-center mb-1">
          <label className="text-xs font-medium text-gray-600">Base Server URL (Familia / Memory / Word)</label>
          <button
            type="button"
            onClick={() => onTestConnection('base', (config.baseServerUrl || '') + '/api/ping')}
            className="text-[11px] text-gray-600 hover:text-black underline cursor-pointer"
          >
            Test
          </button>
        </div>
        <input
          type="text"
          value={config.baseServerUrl || ''}
          onChange={(e) => onChange('baseServerUrl', e.target.value)}
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
        />
        {testStatus.base && (
          <div className={`mt-1 text-[11px] flex items-center gap-1 ${testStatus.base.ok ? 'text-green-600' : 'text-red-500'}`}>
            {testStatus.base.loading ? <RefreshCw size={11} className="animate-spin" /> : testStatus.base.ok ? <Check size={11} /> : <AlertCircle size={11} />}
            <span>{testStatus.base.msg || 'Checking...'}</span>
          </div>
        )}
      </div>

      <div>
        <div className="flex justify-between items-center mb-1">
          <label className="text-xs font-medium text-gray-600">LLM Server URL</label>
          <button
            type="button"
            onClick={() => onTestConnection('llm', (config.llmServerUrl || '').replace(/\/chat\/completions.*/, ''))}
            className="text-[11px] text-gray-600 hover:text-black underline cursor-pointer"
          >
            Test
          </button>
        </div>
        <input
          type="text"
          value={config.llmServerUrl || ''}
          onChange={(e) => onChange('llmServerUrl', e.target.value)}
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">LLM Model Name</label>
          <input
            type="text"
            value={config.llmModel || ''}
            onChange={(e) => onChange('llmModel', e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Search Server URL</label>
          <input
            type="text"
            value={config.searchServerUrl || ''}
            onChange={(e) => onChange('searchServerUrl', e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
          />
        </div>
      </div>
    </div>
  );
}

