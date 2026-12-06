import { useState, useEffect } from 'react';
import { Cpu, Cloud, Mic } from 'lucide-react';
import RunnerFolderPicker from './shared/RunnerFolderPicker';
import WhisperServerControls from './whisper/WhisperServerControls';
import WhisperConfigGrid from './whisper/WhisperConfigGrid';
import WhisperModelPresets from './whisper/WhisperModelPresets';
import CloudSttForm from './whisper/CloudSttForm';

export default function SttRunnerSection({
  sttProviderMode = 'local',
  config = {},
  onSaveSttSettings,
  sttConfig = {},
  sttStatus = {},
  whisperDetected = false,
  whisperPathError = '',
  sttLoading = false,
  sttActionMsg = '',
  engineInstaller = null,
  onSelectFolder,
  onPathChange,
  onVerifyPath,
  onConfigChange,
  onStartServer,
  onStopServer,
  onSelectActiveModel,
  onDownloadModel,
  onDeleteModel
}) {
  const normalizedMode = sttProviderMode === 'cloud' ? 'cloud' : 'local';
  const [viewTab, setViewTab] = useState(normalizedMode);

  const [cloudDraft, setCloudDraft] = useState({
    provider: config.sttCloudProvider || 'openai_compatible',
    endpoint: config.sttCloudEndpoint || 'https://api.groq.com/openai/v1/audio/transcriptions',
    apiKey: config.sttCloudApiKey || '',
    model: config.sttCloudModel || 'whisper-large-v3-turbo',
    language: config.sttLanguage || 'auto'
  });
  const [cloudSaved, setCloudSaved] = useState(false);

  useEffect(() => {
    setViewTab(sttProviderMode === 'cloud' ? 'cloud' : 'local');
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

  const isCloudActive = normalizedMode === 'cloud';
  const isLocalActive = !isCloudActive;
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
          <span>STT Runner</span>
        </div>
        <div>
          {isCloudActive ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
              <Cloud size={11} />
              <span>Active: {cloudDraft.model || 'Cloud STT'}</span>
            </span>
          ) : isRunning ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
              <span>Active: {sttStatus.activeModel || sttConfig.activeModel} (PID: {sttStatus.pid})</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
              <span>Active: {sttConfig.activeModel || 'Local'} (Stopped)</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center p-0.5 bg-gray-200/70 rounded-lg text-xs font-medium">
        <button
          type="button"
          onClick={() => handleModeSwitch('local')}
          className={`flex-1 py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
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
          className={`flex-1 py-1.5 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            viewTab === 'cloud'
              ? 'bg-white text-black shadow-xs font-semibold'
              : 'text-gray-600 hover:text-black'
          }`}
        >
          <Cloud size={13} />
          <span>Cloud API</span>
          {isCloudActive && <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" />}
        </button>
      </div>

      {viewTab === 'local' && (
        <div className="space-y-3">
          <RunnerFolderPicker
            label="whisper.cpp folder"
            value={sttConfig.whisperPath || ''}
            placeholder="Select whisper.cpp folder containing whisper-server..."
            detected={whisperDetected}
            detectedLabel="whisper-server executable detected & verified"
            pathError={whisperPathError}
            emptyHint="Select whisper.cpp folder to download GGML models and run local STT (no ffmpeg needed)."
            loading={sttLoading}
            onSelectFolder={onSelectFolder}
            onPathChange={onPathChange}
            onVerifyPath={onVerifyPath}
            engineInstaller={engineInstaller}
          />

          {whisperDetected && (
            <div className="space-y-3 pt-1 border-t border-gray-100">
              <WhisperServerControls
                isRunning={isRunning}
                sttLoading={sttLoading}
                canStartLocal={canStartLocal}
                sttActionMsg={sttActionMsg}
                port={sttConfig.port}
                downloadingModel={sttStatus.downloadingModel}
                downloadProgress={sttStatus.downloadProgress}
                recentLogs={sttStatus.recentLogs}
                onStartServer={onStartServer}
                onStopServer={onStopServer}
              />
              <WhisperConfigGrid
                language={sttConfig.language}
                port={sttConfig.port}
                useGpu={sttConfig.useGpu}
                onConfigChange={onConfigChange}
              />
              <WhisperModelPresets
                models={sttConfig.models}
                activeModel={sttConfig.activeModel}
                sttLoading={sttLoading}
                downloadingModel={sttStatus.downloadingModel}
                isServerRunning={isRunning}
                onSelectActiveModel={onSelectActiveModel}
                onDownloadModel={onDownloadModel}
                onDeleteModel={onDeleteModel}
              />
            </div>
          )}
        </div>
      )}

      {viewTab === 'cloud' && (
        <CloudSttForm
          cloudDraft={cloudDraft}
          setCloudDraft={setCloudDraft}
          cloudSaved={cloudSaved}
          onSubmit={handleSaveCloud}
        />
      )}
    </div>
  );
}
