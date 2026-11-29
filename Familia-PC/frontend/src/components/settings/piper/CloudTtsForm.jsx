import { Play, RefreshCw } from 'lucide-react';

const CLOUD_TTS_PRESETS = [
  {
    label: 'OpenAI TTS',
    provider: 'openai_compatible',
    endpoint: 'https://api.openai.com/v1/audio/speech',
    model: 'tts-1',
    voice: 'nova'
  },
  {
    label: 'Groq Orpheus',
    provider: 'openai_compatible',
    endpoint: 'https://api.groq.com/openai/v1/audio/speech',
    model: 'canopylabs/orpheus-v1-english',
    voice: 'autumn'
  },
  {
    label: 'ElevenLabs',
    provider: 'elevenlabs',
    endpoint: 'https://api.elevenlabs.io/v1/text-to-speech',
    model: 'eleven_flash_v2_5',
    voice: '21m00Tcm4TlvDq8ikWAM'
  }
];

export default function CloudTtsForm({
  cloudDraft,
  setCloudDraft,
  cloudSaved = false,
  ttsActionMsg = '',
  isTestingTts = false,
  isCloudActive = false,
  onTestVoice,
  onSubmit
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-2.5 text-left">
      <div className="flex flex-wrap items-center gap-1.5">
        {CLOUD_TTS_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() =>
              setCloudDraft((prev) => ({
                ...prev,
                provider: preset.provider,
                endpoint: preset.endpoint,
                model: preset.model,
                voice: preset.voice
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
            <option value="openai_compatible">OpenAI / Groq Speech</option>
            <option value="elevenlabs">ElevenLabs TTS</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] font-medium text-gray-600 block mb-1">
            {cloudDraft.provider === 'elevenlabs' ? 'Voice ID' : 'Voice Name'}
          </label>
          <input
            type="text"
            value={cloudDraft.voice}
            onChange={(e) => setCloudDraft((prev) => ({ ...prev, voice: e.target.value }))}
            placeholder={cloudDraft.provider === 'elevenlabs' ? '21m00Tcm4TlvDq8ikWAM' : 'nova'}
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-mono text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          />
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
            placeholder="sk-... or xi-..."
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-mono text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => onTestVoice?.()}
          disabled={isTestingTts || !isCloudActive}
          title={!isCloudActive ? 'Click Save Cloud TTS first' : ''}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:border-black hover:text-black disabled:opacity-40 cursor-pointer"
        >
          {isTestingTts ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
          <span>Test Voice</span>
        </button>

        <div className="flex items-center gap-2">
          {(cloudSaved || ttsActionMsg) && (
            <span className="text-[11px] text-emerald-700">{cloudSaved ? 'Saved!' : ttsActionMsg}</span>
          )}
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-black text-white hover:bg-gray-800 cursor-pointer"
          >
            Save Cloud TTS
          </button>
        </div>
      </div>
    </form>
  );
}
