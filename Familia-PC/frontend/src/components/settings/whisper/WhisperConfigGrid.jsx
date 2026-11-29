export default function WhisperConfigGrid({
  language = 'auto',
  port = 8085,
  useGpu = false,
  onConfigChange
}) {
  return (
    <div className="grid grid-cols-3 gap-2 text-left">
      <div>
        <label className="text-[11px] font-medium text-gray-600 block mb-1">Language</label>
        <select
          value={language || 'auto'}
          onChange={(e) => onConfigChange?.('language', e.target.value)}
          className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
        >
          <option value="auto">Auto Detect</option>
          <option value="id">Indonesian (id)</option>
          <option value="en">English (en)</option>
        </select>
      </div>

      <div>
        <label className="text-[11px] font-medium text-gray-600 block mb-1">Port</label>
        <input
          type="number"
          min="1024"
          max="65535"
          value={port || 8085}
          onChange={(e) => onConfigChange?.('port', parseInt(e.target.value, 10) || 8085)}
          className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-black"
        />
      </div>

      <div className="flex flex-col justify-end pb-1">
        <label
          className="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer"
          title="Disable to keep GPU VRAM free for llama-server"
        >
          <input
            type="checkbox"
            checked={Boolean(useGpu)}
            onChange={(e) => onConfigChange?.('useGpu', e.target.checked)}
            className="w-3.5 h-3.5 accent-black rounded cursor-pointer"
          />
          <span className="text-[11px] font-medium">Use GPU</span>
        </label>
      </div>
    </div>
  );
}
