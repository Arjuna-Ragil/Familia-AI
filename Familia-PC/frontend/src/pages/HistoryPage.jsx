import { useState, useEffect } from 'react';
import ChatHistoryModal from '../components/viewer/ChatHistoryModal';
import { LifeCycleService, WindowService, emitWailsEvent, onWailsEvent } from '../utils/wails';

const HISTORY_STORAGE_KEY = 'familia_chat_history_sync';

export default function HistoryPage() {
  const [historyState, setHistoryState] = useState(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          chatHistory: Array.isArray(parsed.chatHistory) ? parsed.chatHistory : [],
          characterName: parsed.characterName || localStorage.getItem('familia_char_name') || 'Familia',
          userName: parsed.userName || localStorage.getItem('familia_user_name') || 'You'
        };
      }
    } catch {}
    return {
      chatHistory: [],
      characterName: localStorage.getItem('familia_char_name') || 'Familia',
      userName: localStorage.getItem('familia_user_name') || 'You'
    };
  });

  useEffect(() => {
    const cancel = onWailsEvent('chat_history_updated', (payload) => {
      if (!payload) return;
      setHistoryState({
        chatHistory: Array.isArray(payload.chatHistory) ? payload.chatHistory : [],
        characterName: payload.characterName || 'Familia',
        userName: payload.userName || 'You'
      });
    });

    emitWailsEvent('request_chat_history');
    return () => {
      if (typeof cancel === 'function') cancel();
    };
  }, []);

  return (
    <ChatHistoryModal
      standaloneWindow={true}
      chatHistory={historyState.chatHistory}
      characterName={historyState.characterName}
      userName={historyState.userName}
      onClose={() => WindowService.HideHistoryWindow?.()}
      onOpenFile={(path) => LifeCycleService.OpenFile?.(path)}
      onOpenFolder={(path) => LifeCycleService.OpenFolder?.(path)}
    />
  );
}
