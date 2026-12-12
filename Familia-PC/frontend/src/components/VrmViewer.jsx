import { useEffect, useRef, lazy, Suspense } from 'react';
import ChangingOverlay from './viewer/ChangingOverlay';
import SubtitleOverlay from './viewer/SubtitleOverlay';
import ChatControls from './viewer/ChatControls';
import HiddenControls from './viewer/HiddenControls';
import VirtualPointerOverlay from './viewer/VirtualPointerOverlay';
import { useVrmViewerLogic } from '../hooks/useVrmViewerLogic';
import { WindowService, onWailsEvent } from '../utils/wails';

const VrmScene = lazy(() => import('./VrmScene'));
const PngTuberScene = lazy(() => import('./PngTuberScene'));
const OnboardingWizard = lazy(() => import('./onboarding/OnboardingWizard'));

export default function VrmViewer() {
  const logic = useVrmViewerLogic();
  const raycastHitTestRef = useRef(null);
  const lastInteractiveRef = useRef(true);

  useEffect(() => {
    if (logic.avatarMode !== '3d') {
      lastInteractiveRef.current = true;
      WindowService.SetOverlayInteractive?.(true);
      return;
    }

    const checkPointOverInteractiveUI = (cssX, cssY) => {
      const elements = document.querySelectorAll('[data-interactive-ui="true"]');
      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        if (cssX >= rect.left && cssX <= rect.right && cssY >= rect.top && cssY <= rect.bottom) {
          return true;
        }
      }
      return false;
    };

    const cancelCursor = onWailsEvent('cursor_pos', (pos) => {
      if (!pos) return;
      if (logic.isOnboardingOpen) {
        if (!lastInteractiveRef.current) {
          lastInteractiveRef.current = true;
          WindowService.SetOverlayInteractive?.(true);
        }
        return;
      }

      if (!pos.inside) {
        if (lastInteractiveRef.current) {
          lastInteractiveRef.current = false;
          WindowService.SetOverlayInteractive?.(false);
        }
        return;
      }

      const cssX = pos.normX * window.innerWidth;
      const cssY = pos.normY * window.innerHeight;
      const overUi = checkPointOverInteractiveUI(cssX, cssY);
      const overCharacter = raycastHitTestRef.current
        ? Boolean(raycastHitTestRef.current(pos.normX, pos.normY))
        : false;
      const interactive = overUi || overCharacter;

      if (interactive !== lastInteractiveRef.current) {
        lastInteractiveRef.current = interactive;
        WindowService.SetOverlayInteractive?.(interactive);
      }
    });

    return () => {
      if (typeof cancelCursor === 'function') cancelCursor();
    };
  }, [logic.avatarMode, logic.isOnboardingOpen]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-transparent select-none">
      {logic.avatarMode === '2d' && (
        <ChangingOverlay loadingState={logic.loadingState} />
      )}
      <SubtitleOverlay
        displayedText={logic.state.displayedText}
        isLoading={logic.state.isLoading}
        isRecording={logic.state.isRecording}
        isLooking={logic.isLooking}
        characterName={logic.characterName}
        hasInputBar={logic.showTextInput}
      />
      {!logic.uiHidden && (
        <ChatControls
          state={logic.state}
          actions={logic.actions}
          avatarMode={logic.avatarMode}
          characterName={logic.characterName}
          isGhostMode={logic.isGhostMode}
          showTextInput={logic.showTextInput}
          setShowTextInput={logic.setShowTextInput}
          setUiHidden={logic.setUiHidden}
          onOpenHistory={() => WindowService.ShowHistoryWindow?.()}
          onOpenSettings={() => WindowService.ShowSettingsWindow?.()}
          onFileChange={logic.handleFileChange}
        />
      )}
      {logic.uiHidden && (
        <HiddenControls
          avatarMode={logic.avatarMode}
          onUnhide={() => logic.setUiHidden(false)}
        />
      )}
      <Suspense fallback={null}>
        <OnboardingWizard
          isOpen={logic.isOnboardingOpen}
          onClose={() => logic.setIsOnboardingOpen(false)}
          onConfigSaved={logic.handleConfigSaved}
        />
        {logic.avatarMode === '3d' && <VirtualPointerOverlay />}
        {logic.avatarMode === '3d' && logic.activeModelBlobUrl && (
          <VrmScene
            key={logic.activeModelBlobUrl}
            analyserRef={logic.refs.analyserRef}
            modelUrl={logic.activeModelBlobUrl}
            isSpeaking={logic.state.isSpeaking}
            isLoading={logic.state.isLoading}
            onModelLoad={logic.handleModelLoad}
            onInteraction={logic.handleCompanionInteraction}
            registerHitTest={(fn) => {
              raycastHitTestRef.current = fn;
            }}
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
      </Suspense>
    </div>
  );
}
