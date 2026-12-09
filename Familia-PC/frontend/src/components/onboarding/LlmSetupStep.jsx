import { Cpu, Cloud, CheckCircle2, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import LlamaFolderPicker from '../settings/llama/LlamaFolderPicker';
import LlamaServerControls from '../settings/llama/LlamaServerControls';
import LlamaConfigGrid from '../settings/llama/LlamaConfigGrid';
import LlamaModelPresets from '../settings/llama/LlamaModelPresets';
import CloudModelPresets from '../settings/llama/CloudModelPresets';

export default function LlmSetupStep({
  llmProviderMode = 'local',
  onModeChange,
  llamaConfig = {},
  llamaStatus = {},
  llamaDetected = false,
  llamaPathError = '',
  llamaLoading = false,
  llamaActionMsg = '',
  llamaEngineInstaller = null,
  onSelectLlamaFolder,
  onLlamaPathChange,
  onVerifyLlamaPath,
  onLlamaConfigChange,
  onStartLlama,
  onStopLlama,
  onSelectActiveLlamaModel,
  onAddLlamaModelPreset,
  onDeleteLlamaModelPreset,
  cloudModels = [],
  activeCloudModelId = '',
  onSelectCloudModel,
  onAddCloudModel,
  onDeleteCloudModel,
  llmVerifyState = null,
  onVerifyLlmConnection
}) {
  const isLocal = llmProviderMode !== 'cloud';
  const activeCloud =
    cloudModels.find((m) => m.id === activeCloudModelId) || cloudModels[0] || null;

  return (
    <div className="space-y-4 text-left animate-in fade-in duration-150">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">
          Set up AI Brain (LLM)
        </h3>
        <p className="text-xs text-gray-500 mt-1">
          Choose whether to run an AI model locally on your device or connect to a Cloud API, then verify the connection so chat works right away.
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
            <span>Local (llama.cpp)</span>
          </div>
          <p className={`text-[11px] mt-1 ${isLocal ? 'text-gray-300' : 'text-gray-500'}`}>
            Private &amp; offline on your GPU/CPU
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
            Groq, Gemini, OpenRouter, OpenAI, etc.
          </p>
        </button>
      </div>

      {/* Mode-specific form */}
      {isLocal ? (
        <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
          <LlamaFolderPicker
            llamaPath={llamaConfig.llamaPath}
            llamaDetected={llamaDetected}
            llamaPathError={llamaPathError}
            llamaLoading={llamaLoading}
            onSelectFolder={onSelectLlamaFolder}
            onPathChange={onLlamaPathChange}
            onVerifyPath={onVerifyLlamaPath}
            engineInstaller={llamaEngineInstaller}
          />

          {llamaDetected && (
            <div className="space-y-3 pt-2 border-t border-gray-200/70">
              <LlamaServerControls
                isRunning={Boolean(llamaStatus.isRunning)}
                llamaLoading={llamaLoading}
                llamaActionMsg={llamaActionMsg}
                port={llamaConfig.port}
                activeModel={llamaConfig.activeModel}
                recentLogs={llamaStatus.recentLogs}
                onStartServer={onStartLlama}
                onStopServer={onStopLlama}
              />
              <LlamaConfigGrid
                contextSize={llamaConfig.contextSize}
                gpuLayers={llamaConfig.gpuLayers}
                port={llamaConfig.port}
                sleepIdleSeconds={llamaConfig.sleepIdleSeconds}
                onConfigChange={onLlamaConfigChange}
              />
              <LlamaModelPresets
                models={llamaConfig.models}
                activeModel={llamaConfig.activeModel}
                onSelectActiveModel={onSelectActiveLlamaModel}
                onAddModelPreset={onAddLlamaModelPreset}
                onDeleteModelPreset={onDeleteLlamaModelPreset}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
          <CloudModelPresets
            models={cloudModels}
            activeModelId={activeCloudModelId}
            defaultOpen={cloudModels.length === 0}
            onSelectCloudModel={onSelectCloudModel}
            onAddCloudModel={onAddCloudModel}
            onDeleteCloudModel={onDeleteCloudModel}
          />
          {activeCloud && (
            <div className="text-[11px] text-gray-600 pt-1">
              Selected model: <span className="font-semibold text-gray-900">{activeCloud.alias || activeCloud.model}</span> ({activeCloud.provider || 'Cloud'})
            </div>
          )}
        </div>
      )}

      <div
        className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
          llmVerifyState?.ok
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-amber-50/60 border-amber-200'
        }`}
      >
        <div className="min-w-0 text-xs">
          <div className="font-semibold text-gray-900 flex items-center gap-1.5">
            {llmVerifyState?.ok ? (
              <>
                <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                <span>LLM Verified</span>
              </>
            ) : (
              <>
                <AlertCircle size={14} className="text-amber-600 shrink-0" />
                <span>Verify LLM connection before continuing</span>
              </>
            )}
          </div>
          <p className="text-[11px] text-gray-600 mt-0.5 wrap-break-word">
            {llmVerifyState?.msg ||
              (isLocal
                ? 'Start llama-server (or another local OpenAI server) then click Verify Connection.'
                : 'Add & select a Cloud Model preset above, then click Verify Connection.')}
          </p>
        </div>

        <button
          type="button"
          onClick={onVerifyLlmConnection}
          disabled={llmVerifyState?.loading}
          className="px-3 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-gray-800 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 shrink-0 disabled:opacity-50"
        >
          {llmVerifyState?.loading ? (
            <Loader2 size={13} className="animate-spin" />
          ) : (
            <ShieldCheck size={13} />
          )}
          <span>{llmVerifyState?.loading ? 'Checking...' : 'Verify Connection'}</span>
        </button>
      </div>
    </div>
  );
}
