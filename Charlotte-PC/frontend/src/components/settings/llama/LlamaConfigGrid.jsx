export default function LlamaConfigGrid({
  contextSize = 8192,
  gpuLayers = 99,
  sleepIdleSeconds = 900,
  port = 8080,
  onConfigChange
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <div>
        <label className="text-[11px] font-medium text-gray-600 block mb-0.5">
          Context Size
        </label>
        <input
          type="number"
          value={contextSize || 8192}
          onChange={(e) => onConfigChange('contextSize', parseInt(e.target.value) || 8192)}
          className="w-full px-2.5 py-1 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
        />
      </div>
      <div>
        <label className="text-[11px] font-medium text-gray-600 block mb-0.5">
          GPU Layers (-ngl)
        </label>
        <input
          type="number"
          value={gpuLayers !== undefined ? gpuLayers : 99}
          onChange={(e) => onConfigChange('gpuLayers', parseInt(e.target.value) || 0)}
          className="w-full px-2.5 py-1 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
        />
      </div>
      <div>
        <label className="text-[11px] font-medium text-gray-600 block mb-0.5">
          Sleep Idle (seconds)
        </label>
        <input
          type="number"
          value={sleepIdleSeconds || 900}
          onChange={(e) => onConfigChange('sleepIdleSeconds', parseInt(e.target.value) || 900)}
          title="Waktu idle sebelum melepaskan model dari VRAM GPU (900 detik = 15 menit)"
          className="w-full px-2.5 py-1 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
        />
      </div>
      <div>
        <label className="text-[11px] font-medium text-gray-600 block mb-0.5">
          Server Port
        </label>
        <input
          type="number"
          value={port || 8080}
          onChange={(e) => onConfigChange('port', parseInt(e.target.value) || 8080)}
          className="w-full px-2.5 py-1 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
        />
      </div>
    </div>
  );
}

