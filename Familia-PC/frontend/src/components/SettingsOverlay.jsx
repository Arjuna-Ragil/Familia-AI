import { useRef, useEffect } from 'react';
import { X, Sliders, Move } from 'lucide-react';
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
    isImporting,
    isProactiveSupported,
    loadCustomTools,
    handleToggleScript,
    handleOpenScriptsFolder,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleDeleteMcpServer,
    handleSavePersona,
    handleSaveEndpoints,
    handleTestConnection,
    triggerImport,
    handleOpenWorkspaceFolder,
    handleResetFocusFolder,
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
    handleDeleteLlamaModelPreset,
    handleSelectCloudModel,
    handleAddCloudModel,
    handleDeleteCloudModel,
    handleLlmProviderModeChange,
    handleToggleWebcam,
    handleUpdateProactiveSettings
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

  const scrollContainerRef = useRef(null);

  const handleScroll = (e) => {
    sessionStorage.setItem('familia_settings_scroll', String(e.currentTarget.scrollTop));
  };

  useEffect(() => {
    if (isOpen) {
      const saved = sessionStorage.getItem('familia_settings_scroll');
      if (saved !== null) {
        const top = parseInt(saved, 10);
        requestAnimationFrame(() => {
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = top;
          }
        });
      }
    }
  }, [isOpen]);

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
    <div className="absolute inset-0 z-40 flex items-center justify-center p-3 pointer-events-auto">
      <div className="w-full max-w-xl max-h-[92vh] bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-white/60 flex flex-col overflow-hidden text-gray-800 animate-in fade-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-gray-200/80 flex items-center justify-between bg-white/60">
          <div className="flex items-center gap-2">
            <Sliders size={18} className="text-gray-700" />
            <h2 className="font-bold text-base text-gray-800">Settings</h2>
          </div>
          <div className="flex items-center gap-1">
            <div
              style={{ "--wails-draggable": "drag" }}
              className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-black/5 active:scale-95 transition-all cursor-grab active:cursor-grabbing"
              title="Drag to move window"
            >
              <Move size={16} />
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-black/5 transition-colors cursor-pointer"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto p-4 space-y-4 text-sm"
        >
          <GeneralSection
            isGhostMode={isGhostMode}
            onQuitApp={handleQuitApp}
            webcamEnabled={config.webcamEnabled !== false}
            onToggleWebcam={handleToggleWebcam}
            isProactiveSupported={isProactiveSupported}
            proactiveEnabled={Boolean(config.proactiveEnabled)}
            proactiveIntervalMinutes={config.proactiveIntervalMinutes || 30}
            onUpdateProactive={handleUpdateProactiveSettings}
            onOpenWorkspaceFolder={handleOpenWorkspaceFolder}
            focusFolder={config.focusFolder || ''}
            onResetFocusFolder={handleResetFocusFolder}
          />
          <PersonaSection
            persona={config.persona}
            onSave={handleSavePersona}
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
            llmProviderMode={config.llmProviderMode}
            onModeChange={handleLlmProviderModeChange}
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
            cloudModels={config.cloudModels}
            activeCloudModelId={config.activeCloudModelId}
            onSelectCloudModel={handleSelectCloudModel}
            onAddCloudModel={handleAddCloudModel}
            onDeleteCloudModel={handleDeleteCloudModel}
          />
          <EndpointsSection
            config={config}
            onSave={handleSaveEndpoints}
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

      </div>
    </div>
  );
}
