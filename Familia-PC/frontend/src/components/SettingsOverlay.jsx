import { useRef, useEffect, useState } from 'react';
import { X, Sliders, Move, Settings, User, Server, Wrench } from 'lucide-react';
import { quitWailsApp } from '../utils/wails';
import { useSettingsLogic } from '../hooks/setting/useSettingsLogic';
import GeneralSection from './settings/GeneralSection';
import PersonaSection from './settings/PersonaSection';
import ModelsSection from './settings/ModelsSection';
import PointerSection from './settings/PointerSection';
import EndpointsSection from './settings/EndpointsSection';
import NetworkSection from './settings/NetworkSection';
import VoiceSection from './settings/VoiceSection';
import DynamicToolsSection from './settings/DynamicToolsSection';
import LlmRunnerSection from './settings/LlmRunnerSection';
import SttRunnerSection from './settings/SttRunnerSection';
import TtsRunnerSection from './settings/TtsRunnerSection';
import SystemQuickStartCard from './settings/SystemQuickStartCard';

const SETTINGS_TABS = [
  { id: 'general', label: 'General', icon: Settings },
  { id: 'character', label: 'Character', icon: User },
  { id: 'system', label: 'System', icon: Server },
  { id: 'tools_mcp', label: 'Tools & MCP', icon: Wrench }
];

export default function SettingsOverlay({
  isOpen,
  onClose,
  avatarMode = '3d',
  onChangeAvatarMode,
  idleBrightness = 0.45,
  onIdleBrightnessChange,
  models,
  currentModelIndex,
  onSelectModel,
  onImportModel,
  onDeleteModel,
  onReloadModels,
  images,
  currentImageIndex,
  onSelectImage,
  onImportImage,
  onDeleteImage,
  onReloadImages,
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
  onConfigSaved,
  onOpenOnboarding,
  standaloneWindow = false
}) {
  const {
    config,
    skills,
    showAddMcp,
    setShowAddMcp,
    newMcp,
    setNewMcp,
    testStatus,
    isImporting,
    isProactiveSupported,
    loadSkills,
    handleToggleSkill,
    handleOpenSkillsFolder,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleDeleteMcpServer,
    handleSavePersona,
    handleSaveEndpoints,
    handleTestConnection,
    triggerImport,
    triggerImportImage,
    handleOpenWorkspaceFolder,
    handleResetFocusFolder,
    memoryStatus,
    handleOpenMemoryFolder,
    handleDistillMemoryNow,
    networkStatus,
    loadNetworkStatus,
    generateInvite,
    pairWithInvite,
    removePeer,
    llamaConfig,
    llamaStatus,
    llamaDetected,
    llamaPathError,
    llamaLoading,
    llamaActionMsg,
    llamaEngineInstaller,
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
    handleUpdateProactiveSettings,
    handleUpdateMemorySettings,
    handleSaveSttSettings,
    sttConfig,
    sttStatus,
    whisperDetected,
    whisperPathError,
    sttLoading,
    sttActionMsg,
    whisperEngineInstaller,
    verifyAndLoadWhisperFolder,
    handleSelectWhisperFolder,
    handleSttRunnerConfigChange,
    handleSelectActiveWhisperModel,
    handleDownloadWhisperModel,
    handleDeleteWhisperModel,
    handleStartWhisper,
    handleStopWhisper,
    handleSaveTtsSettings,
    ttsConfig,
    ttsStatus,
    piperDetected,
    piperBinaryName,
    piperPathError,
    ttsLoading,
    ttsActionMsg,
    isTestingTts,
    piperEngineInstaller,
    verifyAndLoadPiperFolder,
    handleSelectPiperFolder,
    handleTtsRunnerConfigChange,
    handleSelectActivePiperModel,
    handleDownloadPiperModel,
    handleDeletePiperModel,
    handleTestVoice,
    quickStarting,
    quickActionMsg,
    handleQuickStartAll,
    handleQuickStopAll,
    saveConfigPatch
  } = useSettingsLogic({
    isOpen,
    voiceVolume,
    voicePitch,
    wakeWordSensitivity,
    wakeWord,
    wakeWordEnabled,
    onConfigSaved,
    onImportModel,
    onImportImage
  });

  const [activeTab, setActiveTab] = useState(() => {
    const saved = sessionStorage.getItem('familia_settings_tab');
    if (saved === 'ai_server') return 'system';
    return SETTINGS_TABS.some(t => t.id === saved) ? saved : 'general';
  });

  const scrollContainerRef = useRef(null);
  const scrollSaveTimerRef = useRef(null);

  const handleScroll = (e) => {
    const top = String(e.currentTarget.scrollTop);
    if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = setTimeout(() => {
      sessionStorage.setItem(`familia_settings_scroll_${activeTab}`, top);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
    };
  }, []);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    sessionStorage.setItem('familia_settings_tab', tabId);
  };

  useEffect(() => {
    if (isOpen) {
      const saved = sessionStorage.getItem(`familia_settings_scroll_${activeTab}`);
      const top = saved !== null ? parseInt(saved, 10) : 0;
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = Number.isNaN(top) ? 0 : top;
        }
      });
    }
  }, [isOpen, activeTab]);

  const handleQuitApp = () => {
    try {
      quitWailsApp();
    } catch (err) {
      console.warn('[Settings] Failed to quit app:', err);
      window.close();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={
        standaloneWindow
          ? 'w-screen h-screen p-1.5 flex items-center justify-center bg-transparent pointer-events-auto'
          : 'absolute inset-0 z-40 flex items-center justify-center pointer-events-auto'
      }
    >
      <div
        className={`w-full h-full ${
          standaloneWindow ? '' : 'max-w-xl'
        } bg-white rounded-2xl shadow-2xl border border-gray-200/80 flex flex-col overflow-hidden text-gray-800 animate-in fade-in zoom-in-95 duration-200`}
      >

        {/* Header */}
        <div
          style={{ '--wails-draggable': 'drag' }}
          className="px-5 py-3.5 border-b border-gray-200/80 flex items-center justify-between bg-white/60 shrink-0 cursor-grab active:cursor-grabbing select-none"
        >
          <div className="flex items-center gap-2 pointer-events-none">
            <Sliders size={18} className="text-gray-700" />
            <h2 className="font-bold text-base text-gray-800">Settings</h2>
          </div>
          <div className="flex items-center gap-1" style={{ '--wails-draggable': 'no-drag' }}>
            <div
              style={{ '--wails-draggable': 'drag' }}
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

        {/* Category Tabs */}
        <div className="mx-4 py-2 border-b border-gray-200/80 bg-white/40 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gray-900 text-white shadow-xs'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-black/5'
                }`}
              >
                <Icon size={13} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          style={{ transform: 'translateZ(0)', willChange: 'scroll-position' }}
          className="flex-1 overflow-y-auto p-4 space-y-4 text-sm overscroll-contain"
        >
          {activeTab === 'general' && (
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
              memoryEnabled={config.memoryEnabled !== false}
              autoDistillMemory={Boolean(config.autoDistillMemory)}
              memoryStatus={memoryStatus}
              onUpdateMemorySettings={handleUpdateMemorySettings}
              onOpenMemoryFolder={handleOpenMemoryFolder}
              onDistillMemoryNow={handleDistillMemoryNow}
              onOpenOnboarding={onOpenOnboarding}
            />
          )}

          {activeTab === 'character' && (
            <>
              <PersonaSection
                persona={config.persona}
                onSave={handleSavePersona}
              />
              <ModelsSection
                avatarMode={avatarMode}
                onChangeAvatarMode={onChangeAvatarMode}
                idleBrightness={idleBrightness}
                onIdleBrightnessChange={onIdleBrightnessChange}
                models={models}
                currentModelIndex={currentModelIndex}
                onSelectModel={onSelectModel}
                onDeleteModel={onDeleteModel}
                onReloadModels={onReloadModels}
                triggerImport={triggerImport}
                images={images}
                currentImageIndex={currentImageIndex}
                onSelectImage={onSelectImage}
                onDeleteImage={onDeleteImage}
                onReloadImages={onReloadImages}
                triggerImportImage={triggerImportImage}
                isImporting={isImporting}
              />
              <PointerSection
                pointerMode={config.pointerMode || 'default'}
                pointerColor={config.pointerColor || '#ec4899'}
                onSavePointerPatch={(patch) => saveConfigPatch(patch, 'pointer')}
              />
              <VoiceSection
                wakeWordEnabled={wakeWordEnabled}
                setWakeWordEnabled={setWakeWordEnabled}
                wakeWord={wakeWord}
                setWakeWord={setWakeWord}
                wakeWordSensitivity={wakeWordSensitivity}
                setWakeWordSensitivity={setWakeWordSensitivity}
                characterName={config.persona?.characterName}
              />
            </>
          )}

          {activeTab === 'system' && (
            <>
              <SystemQuickStartCard
                config={config}
                llamaConfig={llamaConfig}
                llamaStatus={llamaStatus}
                llamaDetected={llamaDetected}
                sttConfig={sttConfig}
                sttStatus={sttStatus}
                whisperDetected={whisperDetected}
                ttsConfig={ttsConfig}
                piperDetected={piperDetected}
                quickStarting={quickStarting}
                quickActionMsg={quickActionMsg}
                onQuickStartAll={handleQuickStartAll}
                onQuickStopAll={handleQuickStopAll}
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
                engineInstaller={llamaEngineInstaller}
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
              <SttRunnerSection
                sttProviderMode={config.sttProviderMode}
                config={config}
                onSaveSttSettings={handleSaveSttSettings}
                sttConfig={sttConfig}
                sttStatus={sttStatus}
                whisperDetected={whisperDetected}
                whisperPathError={whisperPathError}
                sttLoading={sttLoading}
                sttActionMsg={sttActionMsg}
                engineInstaller={whisperEngineInstaller}
                onSelectFolder={handleSelectWhisperFolder}
                onPathChange={(p) => handleSttRunnerConfigChange('whisperPath', p)}
                onVerifyPath={verifyAndLoadWhisperFolder}
                onConfigChange={handleSttRunnerConfigChange}
                onStartServer={handleStartWhisper}
                onStopServer={handleStopWhisper}
                onSelectActiveModel={handleSelectActiveWhisperModel}
                onDownloadModel={handleDownloadWhisperModel}
                onDeleteModel={handleDeleteWhisperModel}
              />
              <TtsRunnerSection
                ttsProviderMode={config.ttsProviderMode}
                config={config}
                voiceVolume={voiceVolume}
                setVoiceVolume={setVoiceVolume}
                voicePitch={voicePitch}
                setVoicePitch={setVoicePitch}
                onSaveTtsSettings={handleSaveTtsSettings}
                ttsConfig={ttsConfig}
                ttsStatus={ttsStatus}
                piperDetected={piperDetected}
                piperBinaryName={piperBinaryName}
                piperPathError={piperPathError}
                ttsLoading={ttsLoading}
                ttsActionMsg={ttsActionMsg}
                isTestingTts={isTestingTts}
                engineInstaller={piperEngineInstaller}
                onSelectFolder={handleSelectPiperFolder}
                onPathChange={(p) => handleTtsRunnerConfigChange('piperPath', p)}
                onVerifyPath={(p) => verifyAndLoadPiperFolder(p, true)}
                onSelectActiveModel={handleSelectActivePiperModel}
                onDownloadModel={handleDownloadPiperModel}
                onDeleteModel={handleDeletePiperModel}
                onTestVoice={handleTestVoice}
              />
              <NetworkSection
                networkStatus={networkStatus}
                onRefresh={loadNetworkStatus}
                onGenerateInvite={generateInvite}
                onPairWithInvite={pairWithInvite}
                onRemovePeer={removePeer}
              />
              <EndpointsSection
                config={config}
                onSave={handleSaveEndpoints}
                onTestConnection={handleTestConnection}
                testStatus={testStatus}
              />
            </>
          )}

          {activeTab === 'tools_mcp' && (
            <DynamicToolsSection
              skills={skills}
              onReloadSkills={loadSkills}
              onOpenSkillsFolder={handleOpenSkillsFolder}
              onToggleSkill={handleToggleSkill}
              mcpServers={config.mcpServers}
              showAddMcp={showAddMcp}
              setShowAddMcp={setShowAddMcp}
              newMcp={newMcp}
              setNewMcp={setNewMcp}
              onAddMcpServer={handleAddMcpServer}
              onToggleMcpServer={handleToggleMcpServer}
              onDeleteMcpServer={handleDeleteMcpServer}
            />
          )}
        </div>

      </div>
    </div>
  );
}
