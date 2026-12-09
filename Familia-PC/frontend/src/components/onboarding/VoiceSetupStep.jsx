import { Cpu, Cloud, Mic, Volume2 } from 'lucide-react';
import RunnerFolderPicker from '../settings/shared/RunnerFolderPicker';
import WhisperServerControls from '../settings/whisper/WhisperServerControls';
import WhisperConfigGrid from '../settings/whisper/WhisperConfigGrid';
import WhisperModelPresets from '../settings/whisper/WhisperModelPresets';
import CloudSttForm from '../settings/whisper/CloudSttForm';
import PiperVoiceControls from '../settings/piper/PiperVoiceControls';
import PiperModelPresets from '../settings/piper/PiperModelPresets';
import CloudTtsForm from '../settings/piper/CloudTtsForm';

export default function VoiceSetupStep({
  kind = 'stt', // 'stt' | 'tts'
  mode = 'local',
  onModeChange,
  // STT props
  sttConfig = {},
  sttStatus = {},
  whisperDetected = false,
  whisperPathError = '',
  sttLoading = false,
  sttActionMsg = '',
  whisperEngineInstaller = null,
  onSelectWhisperFolder,
  onWhisperPathChange,
  onVerifyWhisperPath,
  onSttConfigChange,
  onStartWhisper,
  onStopWhisper,
  onSelectActiveWhisperModel,
  onDownloadWhisperModel,
  onDeleteWhisperModel,
  sttCloudDraft,
  setSttCloudDraft,
  sttCloudSaved = false,
  onSaveCloudStt,
  // TTS props
  ttsConfig = {},
  ttsStatus = {},
  piperDetected = false,
  piperBinaryName = '',
  piperPathError = '',
  ttsLoading = false,
  ttsActionMsg = '',
  isTestingTts = false,
  piperEngineInstaller = null,
  onSelectPiperFolder,
  onPiperPathChange,
  onVerifyPiperPath,
  onSelectActivePiperModel,
  onDownloadPiperModel,
  onDeletePiperModel,
  onTestVoice,
  ttsCloudDraft,
  setTtsCloudDraft,
  ttsCloudSaved = false,
  onSaveCloudTts
}) {
  const isStt = kind === 'stt';
  const isLocal = mode !== 'cloud';
  const Icon = isStt ? Mic : Volume2;

  const canStartLocalStt =
    whisperDetected &&
    Boolean(sttConfig.models?.find((m) => m.fileName === sttConfig.activeModel)?.downloaded);

  const canTestLocalTts =
    piperDetected &&
    Boolean(ttsConfig.models?.find((m) => m.fileName === ttsConfig.activeModel)?.downloaded);

  return (
    <div className="space-y-4 text-left animate-in fade-in duration-150">
      <div>
        <div className="flex items-center gap-2">
          <Icon size={18} className="text-gray-800" />
          <h3 className="text-lg font-semibold text-gray-900">
            {isStt ? 'Voice Input / STT (Optional)' : 'Voice Output / TTS (Optional)'}
          </h3>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          {isStt
            ? 'Let your Familia hear your voice via whisper.cpp or a Cloud STT API. You can skip this and use text chat only.'
            : 'Let your Familia speak aloud via Piper TTS (1-click install) or a Cloud TTS API. You can skip this for silent text replies.'}
        </p>
      </div>

      {/* Mode Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onModeChange('local')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            isLocal
              ? 'border-black bg-gray-900 text-white shadow-xs'
              : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Cpu size={14} />
            <span>{isStt ? 'Local (whisper.cpp)' : 'Local (Piper TTS)'}</span>
          </div>
          <p className={`text-[11px] mt-1 ${isLocal ? 'text-gray-300' : 'text-gray-500'}`}>
            {isStt ? 'Offline speech recognition' : '1-click local voice engine'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onModeChange('cloud')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            !isLocal
              ? 'border-black bg-gray-900 text-white shadow-xs'
              : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Cloud size={14} />
            <span>Cloud API</span>
          </div>
          <p className={`text-[11px] mt-1 ${!isLocal ? 'text-gray-300' : 'text-gray-500'}`}>
            {isStt ? 'Groq, OpenAI, or ElevenLabs' : 'OpenAI, Groq Orpheus, or ElevenLabs'}
          </p>
        </button>
      </div>

      {/* Mode Content */}
      <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
        {isStt ? (
          isLocal ? (
            <>
              <RunnerFolderPicker
                label="whisper.cpp folder"
                value={sttConfig.whisperPath || ''}
                placeholder="Select whisper.cpp folder containing whisper-server..."
                detected={whisperDetected}
                detectedLabel="whisper-server executable detected & verified"
                pathError={whisperPathError}
                emptyHint="Select your whisper.cpp folder or follow the setup guide below."
                loading={sttLoading}
                onSelectFolder={onSelectWhisperFolder}
                onPathChange={onWhisperPathChange}
                onVerifyPath={onVerifyWhisperPath}
                engineInstaller={whisperEngineInstaller}
              />
              {whisperDetected && (
                <div className="space-y-3 pt-2 border-t border-gray-200/70">
                  <WhisperServerControls
                    isRunning={Boolean(sttStatus.isRunning)}
                    sttLoading={sttLoading}
                    canStartLocal={canStartLocalStt}
                    sttActionMsg={sttActionMsg}
                    port={sttConfig.port}
                    downloadingModel={sttStatus.downloadingModel}
                    downloadProgress={sttStatus.downloadProgress}
                    recentLogs={sttStatus.recentLogs}
                    onStartServer={onStartWhisper}
                    onStopServer={onStopWhisper}
                  />
                  <WhisperConfigGrid
                    sttConfig={sttConfig}
                    onConfigChange={onSttConfigChange}
                  />
                  <WhisperModelPresets
                    models={sttConfig.models}
                    activeModel={sttConfig.activeModel}
                    downloadingModel={sttStatus.downloadingModel}
                    downloadProgress={sttStatus.downloadProgress}
                    sttLoading={sttLoading}
                    onSelectActiveModel={onSelectActiveWhisperModel}
                    onDownloadModel={onDownloadWhisperModel}
                    onDeleteModel={onDeleteWhisperModel}
                  />
                </div>
              )}
            </>
          ) : (
            <CloudSttForm
              cloudDraft={sttCloudDraft}
              setCloudDraft={setSttCloudDraft}
              cloudSaved={sttCloudSaved}
              onSubmit={onSaveCloudStt}
            />
          )
        ) : isLocal ? (
          <>
            <RunnerFolderPicker
              label="Piper TTS folder"
              value={ttsConfig.piperPath || ''}
              placeholder="Select folder containing piper_exe / piper..."
              detected={piperDetected}
              detectedLabel={`${piperBinaryName || 'piper'} executable detected & verified`}
              pathError={piperPathError}
              emptyHint="Click Download Engine below to install Piper automatically, or Browse an existing folder."
              loading={ttsLoading}
              onSelectFolder={onSelectPiperFolder}
              onPathChange={onPiperPathChange}
              onVerifyPath={onVerifyPiperPath}
              engineInstaller={piperEngineInstaller}
            />
            {piperDetected && (
              <div className="space-y-3 pt-2 border-t border-gray-200/70">
                <PiperVoiceControls
                  isTestingTts={isTestingTts}
                  ttsLoading={ttsLoading}
                  canTestLocal={canTestLocalTts}
                  ttsActionMsg={ttsActionMsg}
                  downloadingModel={ttsStatus.downloadingModel}
                  downloadProgress={ttsStatus.downloadProgress}
                  onTestVoice={onTestVoice}
                />
                <PiperModelPresets
                  models={ttsConfig.models}
                  activeModel={ttsConfig.activeModel}
                  activeModelSpeakers={ttsConfig.activeModelSpeakers}
                  speakerOptions={ttsConfig.speakerOptions}
                  ttsSid={ttsConfig.ttsSid}
                  downloadingModel={ttsStatus.downloadingModel}
                  downloadProgress={ttsStatus.downloadProgress}
                  ttsLoading={ttsLoading}
                  onSelectActiveModel={onSelectActivePiperModel}
                  onSpeakerChange={(sid) => onSelectActivePiperModel(ttsConfig.activeModel, sid)}
                  onDownloadModel={onDownloadPiperModel}
                  onDeleteModel={onDeletePiperModel}
                />
              </div>
            )}
          </>
        ) : (
          <CloudTtsForm
            cloudDraft={ttsCloudDraft}
            setCloudDraft={setTtsCloudDraft}
            cloudSaved={ttsCloudSaved}
            ttsActionMsg={ttsActionMsg}
            isTestingTts={isTestingTts}
            isCloudActive={!isLocal}
            onTestVoice={onTestVoice}
            onSubmit={onSaveCloudTts}
          />
        )}
      </div>
    </div>
  );
}
