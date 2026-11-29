import { useState, useEffect } from 'react';
import {
  Cpu,
  Cloud,
  Server,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  Volume2,
  RefreshCw,
  Download,
  Play
} from 'lucide-react';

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

export default function TtsRunnerSection({
  ttsProviderMode = 'server',
  config = {},
  onSaveTtsSettings,
  ttsConfig = {},
  ttsStatus = {},
  piperDetected = false,
  piperBinaryName = '',
  piperPathError = '',
  ttsLoading = false,
  ttsActionMsg = '',
  isTestingTts = false,
  onSelectFolder,
  onPathChange,
  onVerifyPath,
  onSelectActiveModel,
  onDownloadModel,
  onTestVoice
}) {
  const [viewTab, setViewTab] = useState(ttsProviderMode || 'server');

  const [cloudDraft, setCloudDraft] = useState({
    provider: config.ttsCloudProvider || 'openai_compatible',
    endpoint: config.ttsCloudEndpoint || 'https://api.openai.com/v1/audio/speech',
    apiKey: config.ttsCloudApiKey || '',
    model: config.ttsCloudModel || 'tts-1',
    voice: config.ttsCloudVoice || 'nova'
  });
  const [cloudSaved, setCloudSaved] = useState(false);

  useEffect(() => {
    if (ttsProviderMode) {
      setViewTab(ttsProviderMode);
    }
  }, [ttsProviderMode]);

  useEffect(() => {
    setCloudDraft({
      provider: config.ttsCloudProvider || 'openai_compatible',
      endpoint: config.ttsCloudEndpoint || 'https://api.openai.com/v1/audio/speech',
      apiKey: config.ttsCloudApiKey || '',
      model: config.ttsCloudModel || 'tts-1',
      voice: config.ttsCloudVoice || 'nova'
    });
  }, [
    config.ttsCloudProvider,
    config.ttsCloudEndpoint,
    config.ttsCloudApiKey,
    config.ttsCloudModel,
    config.ttsCloudVoice
  ]);

  const isLocalActive = ttsProviderMode === 'local';
  const isCloudActive = ttsProviderMode === 'cloud';
  const isServerActive = !isLocalActive && !isCloudActive;

  const handleModeSwitch = async (mode) => {
    setViewTab(mode);
    if (onSaveTtsSettings) {
      await onSaveTtsSettings({ ttsProviderMode: mode });
    }
  };

  const handleSaveCloud = async (e) => {
    e.preventDefault();
    if (!onSaveTtsSettings) return;
    await onSaveTtsSettings({
      ttsProviderMode: 'cloud',
      ttsCloudProvider: cloudDraft.provider,
      ttsCloudEndpoint: cloudDraft.endpoint.trim(),
      ttsCloudApiKey: cloudDraft.apiKey.trim(),
      ttsCloudModel: cloudDraft.model.trim(),
      ttsCloudVoice: cloudDraft.voice.trim()
    });
    setCloudSaved(true);
    setTimeout(() => setCloudSaved(false), 2000);
  };

  const handleSpeakerChange = async (nextSid) => {
    const parsed = Math.max(0, parseInt(nextSid, 10) || 0);
    localStorage.setItem('familia_tts_sid', String(parsed));
    if (onSaveTtsSettings) {
      await onSaveTtsSettings({ ttsSid: parsed });
    }
  };

  const activeModelPreset = (ttsConfig.models || []).find(
    (m) => m.fileName === ttsConfig.activeModel
  );
  const canTestLocal = Boolean(piperDetected && activeModelPreset?.downloaded);
  const speakerCount = ttsConfig.activeModelSpeakers || 1;
  const speakerOptions = Array.isArray(ttsConfig.speakerOptions) ? ttsConfig.speakerOptions : [];

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2 gap-2">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
          <Volume2 size={15} className="text-gray-600" />
          <span>TTS Runner (Text-to-Speech)</span>
        </div>
        <div>
          {isCloudActive ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
              <Cloud size={11} />
              <span>Active: {cloudDraft.voice || cloudDraft.model || 'Cloud TTS'}</span>
            </span>
          ) : isLocalActive ? (
            canTestLocal ? (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
                <span>Active: {ttsConfig.activeModel}</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
                <span>Local Piper (Not Ready)</span>
              </span>
            )
          ) : (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
              <Server size={11} />
              <span>Active: Legacy Server</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center p-0.5 bg-gray-200/70 rounded-lg text-xs font-medium">
        <button
          type="button"
          onClick={() => handleModeSwitch('local')}
          className={`flex-1 py-1.5 px-2 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            viewTab === 'local'
              ? 'bg-white text-black shadow-xs font-semibold'
              : 'text-gray-600 hover:text-black'
          }`}
        >
          <Cpu size={13} />
          <span>Local</span>
          {isLocalActive && <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" />}
        </button>
        <button
          type="button"
          onClick={() => handleModeSwitch('cloud')}
          className={`flex-1 py-1.5 px-2 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            viewTab === 'cloud'
              ? 'bg-white text-black shadow-xs font-semibold'
              : 'text-gray-600 hover:text-black'
          }`}
        >
          <Cloud size={13} />
          <span>Cloud API</span>
          {isCloudActive && <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" />}
        </button>
        <button
          type="button"
          onClick={() => handleModeSwitch('server')}
          className={`flex-1 py-1.5 px-2 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            viewTab === 'server'
              ? 'bg-white text-black shadow-xs font-semibold'
              : 'text-gray-600 hover:text-black'
          }`}
        >
          <Server size={13} />
          <span>Server</span>
          {isServerActive && <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" />}
        </button>
      </div>

      {viewTab === 'local' && (
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1 text-left">
              Piper TTS folder
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={ttsConfig.piperPath || ''}
                onChange={(e) => onPathChange?.(e.target.value)}
                onBlur={() => ttsConfig.piperPath && onVerifyPath?.(ttsConfig.piperPath)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (ttsConfig.piperPath) onVerifyPath?.(ttsConfig.piperPath);
                  }
                }}
                placeholder="Select folder containing piper_exe / piper..."
                title={ttsConfig.piperPath || ''}
                className="flex-1 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono truncate"
              />
              <button
                type="button"
                onClick={onSelectFolder}
                disabled={ttsLoading}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 active:scale-95 transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
              >
                <FolderOpen size={13} />
                <span>Browse</span>
              </button>
            </div>

            {piperDetected ? (
              <div className="mt-1.5 flex items-center gap-1 text-[11px] text-black/80 font-medium">
                <CheckCircle2 size={12} />
                <span>{piperBinaryName || 'piper'} executable detected &amp; verified</span>
              </div>
            ) : piperPathError ? (
              <div className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-600">
                <AlertCircle size={12} />
                <span>{piperPathError}</span>
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-gray-400 text-left">
                Select folder containing compiled piper_exe or piper to manage .onnx voices locally.
              </p>
            )}
          </div>

          {piperDetected && (
            <div className="space-y-3 pt-1 border-t border-gray-100">
              <div className="flex flex-col justify-between gap-2 p-2.5 bg-gray-50/80 border border-gray-200/80 rounded-lg">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onTestVoice?.()}
                      disabled={isTestingTts || ttsLoading || !canTestLocal}
                      title={!canTestLocal ? 'Download or select an existing .onnx voice first' : ''}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black hover:bg-black/75 text-white text-xs font-medium shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {isTestingTts ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
                      <span>Test Voice</span>
                    </button>

                    {ttsActionMsg && (
                      <span className="text-[11px] text-gray-600 font-medium">{ttsActionMsg}</span>
                    )}
                  </div>

                  <span className="text-[11px] text-gray-500">On-demand CLI (0 MB idle RAM)</span>
                </div>

                {ttsStatus.downloadingModel && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-gray-600 font-mono">
                      <span>Downloading {ttsStatus.downloadingModel}</span>
                      <span>{ttsStatus.downloadProgress || 0}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-black transition-all duration-200"
                        style={{ width: `${ttsStatus.downloadProgress || 0}%` }}
                      />
                    </div>
                  </div>
                )}

                {activeModelPreset?.downloaded && (
                  <div className="pt-1 border-t border-gray-200/70 flex items-center justify-between gap-2 text-left">
                    {speakerCount > 1 ? (
                      <>
                        <div className="text-[11px] text-gray-600">
                          <span className="font-medium text-gray-800">Speaker ID</span>{' '}
                          <span className="text-gray-500">(0–{speakerCount - 1}, {speakerCount} voices)</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {speakerOptions.length > 0 && (
                            <select
                              value={config.ttsSid ?? 0}
                              onChange={(e) => handleSpeakerChange(e.target.value)}
                              className="px-2 py-1 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black max-w-[130px]"
                            >
                              {speakerOptions.map((sp) => (
                                <option key={sp.id} value={sp.id}>
                                  #{sp.id} ({sp.name})
                                </option>
                              ))}
                            </select>
                          )}
                          <input
                            type="number"
                            min="0"
                            max={speakerCount - 1}
                            value={config.ttsSid ?? 0}
                            onChange={(e) => handleSpeakerChange(e.target.value)}
                            className="w-16 px-2 py-1 bg-white border border-gray-300 rounded-lg text-xs font-mono text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-gray-500">
                        Single-speaker voice selected (Speaker ID flag omitted automatically).
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 text-left">
                <div className="text-xs font-medium text-gray-600">Piper Voices</div>
                <div className="space-y-1.5">
                  {(ttsConfig.models || []).map((m) => {
                    const isSelected = ttsConfig.activeModel === m.fileName;
                    return (
                      <div
                        key={m.fileName}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                          isSelected
                            ? 'bg-white border-black shadow-xs'
                            : 'bg-white/80 border-gray-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-gray-800 truncate">{m.name}</div>
                          <div className="text-[10px] text-gray-500 font-mono truncate">{m.fileName}</div>
                          {m.note && (
                            <div className="text-[10px] text-gray-500 truncate">{m.note}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {m.downloaded ? (
                            <button
                              type="button"
                              onClick={() => onSelectActiveModel?.(m.fileName)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-black text-white'
                                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              }`}
                            >
                              {isSelected ? 'Selected' : 'Use'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onDownloadModel?.(m.fileName)}
                              disabled={ttsLoading || Boolean(ttsStatus.downloadingModel)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-gray-900 text-white hover:bg-black disabled:opacity-40 cursor-pointer"
                            >
                              <Download size={11} />
                              <span>Download</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {viewTab === 'cloud' && (
        <form onSubmit={handleSaveCloud} className="space-y-2.5 text-left">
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
      )}

      {viewTab === 'server' && (
        <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-600 text-left space-y-2">
          <div>
            <div className="font-medium text-gray-800">Legacy Backend TTS Server</div>
            <div className="text-[11px] text-gray-500">
              Uses <span className="font-mono text-gray-700">{(config.baseServerUrl || 'http://localhost:8081').replace(/\/+$/, '')}/api/tts</span> configured in System Endpoints below (SID: {config.ttsSid ?? 0}).
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTestVoice?.()}
              disabled={isTestingTts || !isServerActive}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-gray-300 bg-white text-[11px] font-medium text-gray-700 hover:border-black hover:text-black disabled:opacity-40 cursor-pointer"
            >
              {isTestingTts ? <RefreshCw size={11} className="animate-spin" /> : <Play size={11} fill="currentColor" />}
              <span>Test Server TTS</span>
            </button>
            {ttsActionMsg && <span className="text-[11px] text-gray-600">{ttsActionMsg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
