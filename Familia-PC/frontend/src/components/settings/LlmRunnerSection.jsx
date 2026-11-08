import { Cpu } from 'lucide-react';
import LlamaFolderPicker from './llama/LlamaFolderPicker';
import LlamaServerControls from './llama/LlamaServerControls';
import LlamaConfigGrid from './llama/LlamaConfigGrid';
import LlamaModelPresets from './llama/LlamaModelPresets';

export default function LlmRunnerSection({
  llamaConfig = {},
  llamaStatus = {},
  llamaDetected = false,
  llamaPathError = '',
  llamaLoading = false,
  llamaActionMsg = '',
  onSelectFolder,
  onPathChange,
  onVerifyPath,
  onConfigChange,
  onStartServer,
  onStopServer,
  onSelectActiveModel,
  onAddModelPreset,
  onDeleteModelPreset
}) {
  const isRunning = Boolean(llamaStatus.isRunning);

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
          <Cpu size={15} />
          <span>Local LLM Runner (llama.cpp)</span>
        </div>
        <div>
          {isRunning ? (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black text-white border border-gray-200">
              <span>Running (PID: {llamaStatus.pid || 'Active'})</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-500 border border-gray-200">
              <span>Stopped</span>
            </span>
          )}
        </div>
      </div>
      <LlamaFolderPicker
        llamaPath={llamaConfig.llamaPath}
        llamaDetected={llamaDetected}
        llamaPathError={llamaPathError}
        llamaLoading={llamaLoading}
        onSelectFolder={onSelectFolder}
        onPathChange={onPathChange}
        onVerifyPath={onVerifyPath}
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
            activeModel={llamaConfig.activeModel}
            onSelectActiveModel={onSelectActiveModel}
            onAddModelPreset={onAddModelPreset}
            onDeleteModelPreset={onDeleteModelPreset}
          />
        </div>
      )}
    </div>
  );
}
