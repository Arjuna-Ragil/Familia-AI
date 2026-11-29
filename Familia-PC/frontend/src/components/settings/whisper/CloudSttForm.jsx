const CLOUD_STT_PRESETS = [
  {
    label: 'Groq Whisper',
    provider: 'openai_compatible',
    endpoint: 'https://api.groq.com/openai/v1/audio/transcriptions',
    model: 'whisper-large-v3-turbo'
  },
  {
    label: 'OpenAI Whisper',
    provider: 'openai_compatible',
    endpoint: 'https://api.openai.com/v1/audio/transcriptions',
    model: 'whisper-1'
  },
  {
    label: 'ElevenLabs Scribe',
    provider: 'elevenlabs',
    endpoint: 'https://api.elevenlabs.io/v1/speech-to-text',
    model: 'scribe_v1'
  }
];

export default function CloudSttForm({
  cloudDraft,
  setCloudDraft,
  cloudSaved = false,
  onSubmit
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-2.5 text-left">
      <div className="flex flex-wrap items-center gap-1.5">
        {CLOUD_STT_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() =>
              setCloudDraft((prev) => ({
                ...prev,
                provider: preset.provider,
                endpoint: preset.endpoint,
                model: preset.model
              }))
            }
            className="px-2 py-1 rounded-md text-[11px] font-medium bg-white border border-gray-300 text-gray-700 hover:border-black hover:text-black cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[11px] font-medium text-gray-600 block mb-1">Provider Format</label>
          <select
            value={cloudDraft.provider}
            onChange={(e) => setCloudDraft((prev) => ({ ...prev, provider: e.target.value }))}
            className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          >
            <option value="openai_compatible">OpenAI / Groq Whisper</option>
            <option value="elevenlabs">ElevenLabs Scribe</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] font-medium text-gray-600 block mb-1">Language</label>
          <select
            value={cloudDraft.language}
            onChange={(e) => setCloudDraft((prev) => ({ ...prev, language: e.target.value }))}
            className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          >
            <option value="auto">Auto Detect</option>
            <option value="id">Indonesian (id)</option>
            <option value="en">English (en)</option>
          </select>
        </div>
      </div>

      <div>
        <label className="text-[11px] font-medium text-gray-600 block mb-1">Endpoint URL</label>
        <input
          type="text"
          value={cloudDraft.endpoint}
          onChange={(e) => setCloudDraft((prev) => ({ ...prev, endpoint: e.target.value }))}
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-mono text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[11px] font-medium text-gray-600 block mb-1">Model ID</label>
          <input
            type="text"
            value={cloudDraft.model}
            onChange={(e) => setCloudDraft((prev) => ({ ...prev, model: e.target.value }))}
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-mono text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-gray-600 block mb-1">API Key</label>
          <input
            type="password"
            value={cloudDraft.apiKey}
            onChange={(e) => setCloudDraft((prev) => ({ ...prev, apiKey: e.target.value }))}
            placeholder="gsk_... or sk-..."
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-mono text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        {cloudSaved && <span className="text-[11px] text-emerald-700">Saved!</span>}
        <button
          type="submit"
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-black text-white hover:bg-gray-800 cursor-pointer"
        >
          Save Cloud STT
        </button>
      </div>
    </form>
  );
}
