import { useState, useEffect } from 'react';
import { Cpu, Cloud, Volume2 } from 'lucide-react';
import RunnerFolderPicker from './shared/RunnerFolderPicker';
import AudioPlaybackControls from './piper/AudioPlaybackControls';
import PiperVoiceControls from './piper/PiperVoiceControls';
import PiperModelPresets from './piper/PiperModelPresets';
import CloudTtsForm from './piper/CloudTtsForm';

export default function TtsRunnerSection({
  ttsProviderMode = 'local',
  config = {},
  voiceVolume = 1,
  setVoiceVolume,
  voicePitch = 0,
  setVoicePitch,
  onSaveTtsSettings,
  ttsConfig = {},
  ttsStatus = {},
  piperDetected = false,
  piperBinaryName = '',
  piperPathError = '',
  ttsLoading = false,
  ttsActionMsg = '',
  isTestingTts = false,
  engineInstaller = null,
  onSelectFolder,
  onPathChange,
  onVerifyPath,
  onSelectActiveModel,
  onDownloadModel,
  onDeleteModel,
  onTestVoice
}) {
  const normalizedMode = ttsProviderMode === 'cloud' ? 'cloud' : 'local';
  const [viewTab, setViewTab] = useState(normalizedMode);

  const [cloudDraft, setCloudDraft] = useState({
    provider: config.ttsCloudProvider || 'openai_compatible',
    endpoint: config.ttsCloudEndpoint || 'https://api.openai.com/v1/audio/speech',
    apiKey: config.ttsCloudApiKey || '',
    model: config.ttsCloudModel || 'tts-1',
    voice: config.ttsCloudVoice || 'nova'
  });
  const [cloudSaved, setCloudSaved] = useState(false);

  useEffect(() => {
    setViewTab(ttsProviderMode === 'cloud' ? 'cloud' : 'local');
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

  const isCloudActive = normalizedMode === 'cloud';
  const isLocalActive = !isCloudActive;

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
          <span>TTS Runner</span>
        </div>
        <div>
          {isCloudActive ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
              <Cloud size={11} />
              <span>Active: {cloudDraft.voice || cloudDraft.model || 'Cloud TTS'}</span>
            </span>
          ) : canTestLocal ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
              <span>Active: {ttsConfig.activeModel}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
              <span>Local Piper (Not Ready)</span>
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

      <AudioPlaybackControls
        voiceVolume={voiceVolume}
        setVoiceVolume={setVoiceVolume}
        voicePitch={voicePitch}
        setVoicePitch={setVoicePitch}
      />

      {viewTab === 'local' && (
        <div className="space-y-3">
          <RunnerFolderPicker
            label="Piper TTS folder"
            value={ttsConfig.piperPath || ''}
            placeholder="Select folder containing piper_exe / piper..."
            detected={piperDetected}
            detectedLabel={`${piperBinaryName || 'piper'} executable detected & verified`}
            pathError={piperPathError}
            emptyHint="Select folder containing compiled piper_exe or piper to manage .onnx voices locally."
            loading={ttsLoading}
            onSelectFolder={onSelectFolder}
            onPathChange={onPathChange}
            onVerifyPath={onVerifyPath}
            engineInstaller={engineInstaller}
          />

          {piperDetected && (
            <div className="space-y-3 pt-1 border-t border-gray-100">
              <PiperVoiceControls
                isTestingTts={isTestingTts}
                ttsLoading={ttsLoading}
                canTestLocal={canTestLocal}
                ttsActionMsg={ttsActionMsg}
                downloadingModel={ttsStatus.downloadingModel}
                downloadProgress={ttsStatus.downloadProgress}
                modelDownloaded={Boolean(activeModelPreset?.downloaded)}
                speakerCount={speakerCount}
                speakerOptions={speakerOptions}
                ttsSid={config.ttsSid}
                onTestVoice={onTestVoice}
                onSpeakerChange={handleSpeakerChange}
              />
              <PiperModelPresets
                models={ttsConfig.models}
                activeModel={ttsConfig.activeModel}
                ttsLoading={ttsLoading}
                downloadingModel={ttsStatus.downloadingModel}
                onSelectActiveModel={onSelectActiveModel}
                onDownloadModel={onDownloadModel}
                onDeleteModel={onDeleteModel}
              />
            </div>
          )}
        </div>
      )}

      {viewTab === 'cloud' && (
        <CloudTtsForm
          cloudDraft={cloudDraft}
          setCloudDraft={setCloudDraft}
          cloudSaved={cloudSaved}
          ttsActionMsg={ttsActionMsg}
          isTestingTts={isTestingTts}
          isCloudActive={isCloudActive}
          onTestVoice={onTestVoice}
          onSubmit={handleSaveCloud}
        />
      )}
    </div>
  );
}
