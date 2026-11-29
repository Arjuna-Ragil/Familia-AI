import { useState, useEffect } from 'react';
import {
  Cpu,
  Cloud,
  Server,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  Play,
  Square,
  RefreshCw,
  Terminal,
  Download,
  Mic
} from 'lucide-react';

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

export default function SttRunnerSection({
  sttProviderMode = 'server',
  config = {},
  onSaveSttSettings,
  sttConfig = {},
  sttStatus = {},
  whisperDetected = false,
  whisperPathError = '',
  sttLoading = false,
  sttActionMsg = '',
  onSelectFolder,
  onPathChange,
  onVerifyPath,
  onConfigChange,
  onStartServer,
  onStopServer,
  onSelectActiveModel,
  onDownloadModel
}) {
  const [viewTab, setViewTab] = useState(sttProviderMode || 'server');
  const [showLogs, setShowLogs] = useState(false);

  const [cloudDraft, setCloudDraft] = useState({
    provider: config.sttCloudProvider || 'openai_compatible',
    endpoint: config.sttCloudEndpoint || 'https://api.groq.com/openai/v1/audio/transcriptions',
    apiKey: config.sttCloudApiKey || '',
    model: config.sttCloudModel || 'whisper-large-v3-turbo',
    language: config.sttLanguage || 'auto'
  });
  const [cloudSaved, setCloudSaved] = useState(false);

  useEffect(() => {
    if (sttProviderMode) {
      setViewTab(sttProviderMode);
    }
  }, [sttProviderMode]);

  useEffect(() => {
    setCloudDraft({
      provider: config.sttCloudProvider || 'openai_compatible',
      endpoint: config.sttCloudEndpoint || 'https://api.groq.com/openai/v1/audio/transcriptions',
      apiKey: config.sttCloudApiKey || '',
      model: config.sttCloudModel || 'whisper-large-v3-turbo',
      language: config.sttLanguage || 'auto'
    });
  }, [
    config.sttCloudProvider,
    config.sttCloudEndpoint,
    config.sttCloudApiKey,
    config.sttCloudModel,
    config.sttLanguage
  ]);

  const isLocalActive = sttProviderMode === 'local';
  const isCloudActive = sttProviderMode === 'cloud';
  const isServerActive = !isLocalActive && !isCloudActive;
  const isRunning = Boolean(sttStatus.isRunning);

  const handleModeSwitch = async (mode) => {
    setViewTab(mode);
    if (onSaveSttSettings) {
      await onSaveSttSettings({ sttProviderMode: mode });
    }
  };

  const handleSaveCloud = async (e) => {
    e.preventDefault();
    if (!onSaveSttSettings) return;
    await onSaveSttSettings({
      sttProviderMode: 'cloud',
      sttCloudProvider: cloudDraft.provider,
      sttCloudEndpoint: cloudDraft.endpoint.trim(),
      sttCloudApiKey: cloudDraft.apiKey.trim(),
      sttCloudModel: cloudDraft.model.trim(),
      sttLanguage: cloudDraft.language
    });
    setCloudSaved(true);
    setTimeout(() => setCloudSaved(false), 2000);
  };

  const activeModelPreset = (sttConfig.models || []).find(
    (m) => m.fileName === sttConfig.activeModel
  );
  const canStartLocal = Boolean(whisperDetected && activeModelPreset?.downloaded);

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2 gap-2">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
          <Mic size={15} className="text-gray-600" />
          <span>STT Runner (Speech-to-Text)</span>
        </div>
        <div>
          {isCloudActive ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
              <Cloud size={11} />
              <span>Active: {cloudDraft.model || 'Cloud STT'}</span>
            </span>
          ) : isLocalActive ? (
            isRunning ? (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
                <span>Active: {sttStatus.activeModel || sttConfig.activeModel} (PID: {sttStatus.pid})</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
                <span>Active: {sttConfig.activeModel || 'Local'} (Stopped)</span>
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
              whisper.cpp folder
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={sttConfig.whisperPath || ''}
                onChange={(e) => onPathChange?.(e.target.value)}
                onBlur={() => sttConfig.whisperPath && onVerifyPath?.(sttConfig.whisperPath)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (sttConfig.whisperPath) onVerifyPath?.(sttConfig.whisperPath);
                  }
                }}
                placeholder="Select whisper.cpp folder containing whisper-server..."
                title={sttConfig.whisperPath || ''}
                className="flex-1 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono truncate"
              />
              <button
                type="button"
                onClick={onSelectFolder}
                disabled={sttLoading}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 active:scale-95 transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
              >
                <FolderOpen size={13} />
                <span>Browse</span>
              </button>
            </div>

            {whisperDetected ? (
              <div className="mt-1.5 flex items-center gap-1 text-[11px] text-black/80 font-medium">
                <CheckCircle2 size={12} />
                <span>whisper-server executable detected & verified</span>
              </div>
            ) : whisperPathError ? (
              <div className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-600">
                <AlertCircle size={12} />
                <span>{whisperPathError}</span>
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-gray-400 text-left">
                Select whisper.cpp folder to download GGML models and run local STT (no ffmpeg needed).
              </p>
            )}
          </div>

          {whisperDetected && (
            <div className="space-y-3 pt-1 border-t border-gray-100">
              <div className="flex flex-col justify-between gap-2 p-2.5 bg-gray-50/80 border border-gray-200/80 rounded-lg">
                <div className="flex items-center gap-2 flex-wrap">
                  {isRunning ? (
                    <button
                      type="button"
                      onClick={onStopServer}
                      disabled={sttLoading}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-600 border border-gray-200 hover:text-black text-xs font-medium shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {sttLoading ? <RefreshCw size={12} className="animate-spin" /> : <Square size={12} fill="currentColor" />}
                      <span>Stop whisper-server</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onStartServer}
                      disabled={sttLoading || !canStartLocal}
                      title={!canStartLocal ? 'Download or select an existing .bin model first' : ''}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black hover:bg-black/75 text-white text-xs font-medium shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {sttLoading ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} fill="currentColor" />}
                      <span>Start whisper-server</span>
                    </button>
                  )}

                  {sttActionMsg && (
                    <span className="text-[11px] text-gray-600 font-medium">{sttActionMsg}</span>
                  )}
                </div>

                {sttStatus.downloadingModel && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-gray-600 font-mono">
                      <span>Downloading {sttStatus.downloadingModel}</span>
                      <span>{sttStatus.downloadProgress || 0}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-black transition-all duration-200"
                        style={{ width: `${sttStatus.downloadProgress || 0}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-gray-500 font-mono">
                    Port: {sttConfig.port || 8085}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLogs(!showLogs)}
                    className="flex items-center gap-1 text-[11px] text-gray-600 hover:text-black cursor-pointer underline"
                  >
                    <Terminal size={11} />
                    <span>{showLogs ? 'Close Log' : 'Show Log'}</span>
                  </button>
                </div>
              </div>

              {showLogs && (
                <div className="bg-neutral-900 border border-neutral-800 text-neutral-300 font-mono text-[10px] p-2.5 rounded-lg max-h-36 overflow-y-auto space-y-0.5 select-text">
                  <div className="text-neutral-500 border-b border-neutral-800 pb-1 mb-1 font-sans text-[10px] flex justify-between">
                    <span>Output Console whisper-server (last 50 lines)</span>
                    <span>Port {sttConfig.port || 8085}</span>
                  </div>
                  {sttStatus.recentLogs && sttStatus.recentLogs.length > 0 ? (
                    sttStatus.recentLogs.map((log, idx) => (
                      <div key={idx} className="leading-tight break-all text-left">
                        {log}
                      </div>
                    ))
                  ) : (
                    <div className="text-neutral-500 italic">No output log from server</div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-left">
                <div>
                  <label className="text-[11px] font-medium text-gray-600 block mb-1">Language</label>
                  <select
                    value={sttConfig.language || 'auto'}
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
                    value={sttConfig.port || 8085}
                    onChange={(e) => onConfigChange?.('port', parseInt(e.target.value, 10) || 8085)}
                    className="w-full px-2 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-black"
                  />
                </div>

                <div className="flex flex-col justify-end pb-1">
                  <label className="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer" title="Disable to keep GPU VRAM free for llama-server">
                    <input
                      type="checkbox"
                      checked={Boolean(sttConfig.useGpu)}
                      onChange={(e) => onConfigChange?.('useGpu', e.target.checked)}
                      className="w-3.5 h-3.5 accent-black rounded cursor-pointer"
                    />
                    <span className="text-[11px] font-medium">Use GPU</span>
                  </label>
                </div>
              </div>

              <div className="space-y-1.5 text-left">
                <div className="text-xs font-medium text-gray-600">Whisper Models</div>
                <div className="space-y-1.5">
                  {(sttConfig.models || []).map((m) => {
                    const isSelected = sttConfig.activeModel === m.fileName;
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
                              disabled={sttLoading || Boolean(sttStatus.downloadingModel)}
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
      )}

      {viewTab === 'server' && (
        <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-600 text-left space-y-1">
          <div className="font-medium text-gray-800">Legacy Backend STT Server</div>
          <div className="text-[11px] text-gray-500">
            Uses <span className="font-mono text-gray-700">{(config.baseServerUrl || 'http://localhost:8081').replace(/\/+$/, '')}/api/stt</span> configured in System Endpoints below.
          </div>
        </div>
      )}
    </div>
  );
}
