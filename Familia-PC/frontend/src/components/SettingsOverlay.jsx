import { X, Sliders, Check, RefreshCw, Power } from 'lucide-react';
import { Quit } from '../../wailsjs/runtime/runtime';
import { useSettingsLogic } from '../hooks/setting/useSettingsLogic';
import GeneralSection from './settings/GeneralSection';
import PersonaSection from './settings/PersonaSection';
import ModelsSection from './settings/ModelsSection';
import EndpointsSection from './settings/EndpointsSection';
import NetworkSection from './settings/NetworkSection';
import VoiceSection from './settings/VoiceSection';
import DynamicToolsSection from './settings/DynamicToolsSection';
import LlmRunnerSection from './settings/LlmRunnerSection';

export default function SettingsOverlay({
  isOpen,
  onClose,
  models,
  currentModelIndex,
  onSelectModel,
  onImportModel,
  onDeleteModel,
  onReloadModels,
  voiceVolume,
  setVoiceVolume,
  voicePitch,
  setVoicePitch,
  wakeWordSensitivity,
  setWakeWordSensitivity,
  wakeWord,
  setWakeWord,
  wakeWordEnabled,
  setWakeWordEnabled,
  isGhostMode,
  onConfigSaved
}) {
  const {
    config,
    setConfig,
    customTools,
    showAddMcp,
    setShowAddMcp,
    newMcp,
    setNewMcp,
    testStatus,
    isSaving,
    saveSuccess,
    isImporting,
    loadCustomTools,
    handleToggleScript,
    handleOpenScriptsFolder,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleDeleteMcpServer,
    handlePersonaChange,
    handleSystemChange,
    handleTestConnection,
    handleSave,
    triggerImport,
    networkStatus,
    loadNetworkStatus,
    llamaConfig,
    llamaStatus,
    llamaDetected,
    llamaPathError,
    llamaLoading,
    llamaActionMsg,
    handleSelectLlamaFolder,
    verifyAndLoadLlamaFolder,
    handleLlamaConfigChange,
    handleStartLlama,
    handleStopLlama,
    handleSelectActiveLlamaModel,
    handleAddLlamaModelPreset,
    handleDeleteLlamaModelPreset
  } = useSettingsLogic({
    isOpen,
    voiceVolume,
    voicePitch,
    wakeWordSensitivity,
    wakeWord,
    wakeWordEnabled,
    onConfigSaved,
    onImportModel
  });

  const handleQuitApp = () => {
    try {
      Quit();
    } catch (err) {
      console.warn('[Settings] Failed to call Quit():', err);
      if (typeof window !== 'undefined' && window.runtime?.Quit) {
        window.runtime.Quit();
      } else {
        window.close();
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 z-40 bg-black/30 backdrop-blur-sm flex items-center justify-center p-3 pointer-events-auto">
      <div className="w-full max-w-xl max-h-[92vh] bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-white/60 flex flex-col overflow-hidden text-gray-800 animate-in fade-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-gray-200/80 flex items-center justify-between bg-white/60">
          <div className="flex items-center gap-2">
            <Sliders size={18} className="text-gray-700" />
            <h2 className="font-bold text-base text-gray-800">Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-black/5 transition-colors cursor-pointer"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
          <GeneralSection isGhostMode={isGhostMode} />
          <PersonaSection
            persona={config.persona}
            onChange={handlePersonaChange}
          />
          <ModelsSection
            models={models}
            currentModelIndex={currentModelIndex}
            onSelectModel={onSelectModel}
            onDeleteModel={onDeleteModel}
            onReloadModels={onReloadModels}
            triggerImport={triggerImport}
            isImporting={isImporting}
          />
          <VoiceSection
            voiceVolume={voiceVolume}
            setVoiceVolume={setVoiceVolume}
            voicePitch={voicePitch}
            setVoicePitch={setVoicePitch}
            ttsSid={config.ttsSid}
            onSidChange={(newSid) => setConfig(prev => ({ ...prev, ttsSid: newSid }))}
            wakeWordEnabled={wakeWordEnabled}
            setWakeWordEnabled={setWakeWordEnabled}
            wakeWord={wakeWord}
            setWakeWord={setWakeWord}
            wakeWordSensitivity={wakeWordSensitivity}
            setWakeWordSensitivity={setWakeWordSensitivity}
            characterName={config.persona?.characterName}
          />
          <LlmRunnerSection
            llamaConfig={llamaConfig}
            llamaStatus={llamaStatus}
            llamaDetected={llamaDetected}
            llamaPathError={llamaPathError}
            llamaLoading={llamaLoading}
            llamaActionMsg={llamaActionMsg}
            onSelectFolder={handleSelectLlamaFolder}
            onPathChange={(p) => handleLlamaConfigChange('llamaPath', p)}
            onVerifyPath={verifyAndLoadLlamaFolder}
            onConfigChange={handleLlamaConfigChange}
            onStartServer={handleStartLlama}
            onStopServer={handleStopLlama}
            onSelectActiveModel={handleSelectActiveLlamaModel}
            onAddModelPreset={handleAddLlamaModelPreset}
            onDeleteModelPreset={handleDeleteLlamaModelPreset}
          />
          <EndpointsSection
            config={config}
            onChange={handleSystemChange}
            onTestConnection={handleTestConnection}
            testStatus={testStatus}
          />
          <NetworkSection
            networkStatus={networkStatus}
            onRefresh={loadNetworkStatus}
          />
          <DynamicToolsSection
            customTools={customTools}
            onReloadTools={loadCustomTools}
            onOpenScriptsFolder={handleOpenScriptsFolder}
            onToggleScript={handleToggleScript}
            mcpServers={config.mcpServers}
            showAddMcp={showAddMcp}
            setShowAddMcp={setShowAddMcp}
            newMcp={newMcp}
            setNewMcp={setNewMcp}
            onAddMcpServer={handleAddMcpServer}
            onToggleMcpServer={handleToggleMcpServer}
            onDeleteMcpServer={handleDeleteMcpServer}
          />
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-gray-200/80 bg-white/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleQuitApp}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-200 border border-red-200/80 hover:border-red-600 active:scale-95 transition-all cursor-pointer shadow-xs group"
              title="Turn off / Exit Familia"
            >
              <Power size={13} className="transition-colors" />
              <span>Exit</span>
            </button>

            {saveSuccess && (
              <span className="text-xs font-semibold text-green-600 flex items-center gap-1 animate-in fade-in duration-150">
                <Check size={13} />
                <span>Saved</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-4 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
            >
              {isSaving && <RefreshCw size={12} className="animate-spin" />}
              <span>Save Changes</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
