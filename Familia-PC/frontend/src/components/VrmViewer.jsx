import VrmScene from './VrmScene';
import PngTuberScene from './PngTuberScene';
import SettingsOverlay from './SettingsOverlay';
import OnboardingWizard from './onboarding/OnboardingWizard';
import ChangingOverlay from './viewer/ChangingOverlay';
import SubtitleOverlay from './viewer/SubtitleOverlay';
import ChatHistoryModal from './viewer/ChatHistoryModal';
import ChatControls from './viewer/ChatControls';
import HiddenControls from './viewer/HiddenControls';
import { useVrmViewerLogic } from '../hooks/useVrmViewerLogic';

export default function VrmViewer() {
  const logic = useVrmViewerLogic();

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-transparent">
      <ChangingOverlay loadingState={logic.loadingState} />
      <SubtitleOverlay
        displayedText={logic.state.displayedText}
        isLoading={logic.state.isLoading}
        isRecording={logic.state.isRecording}
        isLooking={logic.isLooking}
        characterName={logic.characterName}
      />
      {logic.showChatLog && !logic.uiHidden && (
        <ChatHistoryModal
          chatHistory={logic.state.chatHistory}
          characterName={logic.characterName}
          userName={logic.userName}
          onClose={() => logic.setShowChatLog(false)}
          onOpenFile={logic.actions.openFile}
          onOpenFolder={logic.actions.openFolder}
        />
      )}
      {!logic.uiHidden && (
        <ChatControls
          state={logic.state}
          actions={logic.actions}
          characterName={logic.characterName}
          isGhostMode={logic.isGhostMode}
          showChatLog={logic.showChatLog}
          setShowChatLog={logic.setShowChatLog}
          setUiHidden={logic.setUiHidden}
          setIsSettingsOpen={logic.setIsSettingsOpen}
          onFileChange={logic.handleFileChange}
        />
      )}
      {logic.uiHidden && (
        <HiddenControls onUnhide={() => logic.setUiHidden(false)} />
      )}
      <SettingsOverlay
        isOpen={logic.isSettingsOpen}
        onClose={() => logic.setIsSettingsOpen(false)}
        avatarMode={logic.avatarMode}
        onChangeAvatarMode={logic.handleAvatarModeChange}
        idleBrightness={logic.idleBrightness}
        onIdleBrightnessChange={logic.handleIdleBrightnessChange}
        models={logic.models}
        currentModelIndex={logic.currentModelIndex}
        onSelectModel={logic.handleModelChange}
        onImportModel={logic.handleImportModel}
        onDeleteModel={logic.handleDeleteModel}
        onReloadModels={logic.loadAvailableModels}
        images={logic.images}
        currentImageIndex={logic.currentImageIndex}
        onSelectImage={logic.handleImageChange}
        onImportImage={logic.handleImportImage}
        onDeleteImage={logic.handleDeleteImage}
        onReloadImages={logic.loadAvailableImages}
        voiceVolume={logic.voiceVolume}
        setVoiceVolume={logic.setVoiceVolume}
        voicePitch={logic.voicePitch}
        setVoicePitch={logic.setVoicePitch}
        wakeWordSensitivity={logic.wakeWordSensitivity}
        setWakeWordSensitivity={logic.setWakeWordSensitivity}
        wakeWord={logic.wakeWord}
        setWakeWord={logic.setWakeWord}
        wakeWordEnabled={logic.wakeWordEnabled}
        setWakeWordEnabled={logic.setWakeWordEnabled}
        isGhostMode={logic.isGhostMode}
        onConfigSaved={logic.handleConfigSaved}
        onOpenOnboarding={logic.handleOpenOnboarding}
      />
      <OnboardingWizard
        isOpen={logic.isOnboardingOpen}
        onClose={() => logic.setIsOnboardingOpen(false)}
        onConfigSaved={logic.handleConfigSaved}
      />
      {logic.avatarMode === '3d' && logic.activeModelBlobUrl && (
        <VrmScene
          key={logic.activeModelBlobUrl}
          analyserRef={logic.refs.analyserRef}
          modelUrl={logic.activeModelBlobUrl}
          onModelLoad={logic.handleModelLoad}
        />
      )}
      {logic.avatarMode === '2d' && (
        <PngTuberScene
          key={logic.activeImageUrl || 'empty-2d'}
          imageUrl={logic.activeImageUrl}
          isSpeaking={logic.state.isSpeaking}
          analyserRef={logic.refs.analyserRef}
          idleBrightness={logic.idleBrightness}
          onImageLoad={logic.handleImageLoad}
        />
      )}
    </div>
  );
}
