import { useState, useEffect } from 'react';
import { Cpu, Cloud } from 'lucide-react';
import LlamaFolderPicker from './llama/LlamaFolderPicker';
import LlamaServerControls from './llama/LlamaServerControls';
import LlamaConfigGrid from './llama/LlamaConfigGrid';
import LlamaModelPresets from './llama/LlamaModelPresets';
import CloudModelPresets from './llama/CloudModelPresets';

export default function LlmRunnerSection({
  llmProviderMode = 'local',
  onModeChange,

  llamaConfig = {},
  llamaStatus = {},
  llamaDetected = false,
  llamaPathError = '',
  llamaLoading = false,
  llamaActionMsg = '',
  engineInstaller = null,
  onSelectFolder,
  onPathChange,
  onVerifyPath,
  onConfigChange,
  onStartServer,
  onStopServer,
  onSelectActiveModel,
  onAddModelPreset,
  onDeleteModelPreset,

  cloudModels = [],
  activeCloudModelId = '',
  onSelectCloudModel,
  onAddCloudModel,
  onDeleteCloudModel
}) {
  const [viewTab, setViewTab] = useState(() => {
    return localStorage.getItem('familia_llm_view_tab') || llmProviderMode || 'local';
  });

  useEffect(() => {
    if (llmProviderMode) {
      setViewTab(llmProviderMode);
      localStorage.setItem('familia_llm_view_tab', llmProviderMode);
    }
  }, [llmProviderMode]);

  const handleModeSwitch = (mode) => {
    setViewTab(mode);
    localStorage.setItem('familia_llm_view_tab', mode);
    onModeChange?.(mode);
  };

  const isLocalActive = llmProviderMode === 'local';
  const isCloudActive = llmProviderMode === 'cloud';

  const isRunning = Boolean(llamaStatus.isRunning);
  const activeCloudModel = cloudModels.find(
    (m) => m.id === activeCloudModelId || m.model === activeCloudModelId
  );

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
          <span>LLM Runner</span>
        </div>
        <div>
          {isCloudActive ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
              <Cloud size={11} />
              <span>Active: {activeCloudModel ? (activeCloudModel.alias || activeCloudModel.model) : 'Cloud Model'}</span>
            </span>
          ) : (
            isRunning ? (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200 shadow-xs">
                <span>Active: {llamaConfig.activeModel || 'Local'} (PID: {llamaStatus.pid || 'Running'})</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
                <span>Active: {llamaConfig.activeModel || 'Local'} (Stopped)</span>
              </span>
            )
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
          {isLocalActive && (
            <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" title="Active Runner" />
          )}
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
          {isCloudActive && (
            <span className="w-1.5 h-1.5 rounded-full bg-black inline-block ml-0.5" title="Active Runner" />
          )}
        </button>
      </div>

      {viewTab === 'local' && (
        <div className="space-y-3 animate-in fade-in duration-150">
          <LlamaFolderPicker
            llamaPath={llamaConfig.llamaPath}
            llamaDetected={llamaDetected}
            llamaPathError={llamaPathError}
            llamaLoading={llamaLoading}
            onSelectFolder={onSelectFolder}
            onPathChange={onPathChange}
            onVerifyPath={onVerifyPath}
            engineInstaller={engineInstaller}
          />

          {llamaDetected && (
            <div className="space-y-3 pt-1 border-t border-gray-100 animate-in fade-in duration-200">
              <LlamaServerControls
                isRunning={isRunning}
                llamaLoading={llamaLoading}
                llamaActionMsg={llamaActionMsg}
                port={llamaConfig.port}
                activeModel={llamaConfig.activeModel}
                recentLogs={llamaStatus.recentLogs}
                onStartServer={onStartServer}
                onStopServer={onStopServer}
              />
              <LlamaConfigGrid
                contextSize={llamaConfig.contextSize}
                gpuLayers={llamaConfig.gpuLayers}
                sleepIdleSeconds={llamaConfig.sleepIdleSeconds}
                port={llamaConfig.port}
                onConfigChange={onConfigChange}
              />
              <LlamaModelPresets
                models={llamaConfig.models}
                activeModel={isLocalActive ? llamaConfig.activeModel : ''}
                onSelectActiveModel={onSelectActiveModel}
                onAddModelPreset={onAddModelPreset}
                onDeleteModelPreset={onDeleteModelPreset}
              />
            </div>
          )}
        </div>
      )}

      {viewTab === 'cloud' && (
        <div className="animate-in fade-in duration-150">
          <CloudModelPresets
            models={cloudModels}
            activeModelId={isCloudActive ? activeCloudModelId : ''}
            onSelectCloudModel={onSelectCloudModel}
            onAddCloudModel={onAddCloudModel}
            onDeleteCloudModel={onDeleteCloudModel}
          />
        </div>
      )}
    </div>
  );
}
