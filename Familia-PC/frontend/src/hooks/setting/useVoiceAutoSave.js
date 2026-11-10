import { useEffect, useRef } from 'react';

export function useVoiceAutoSave({
  voiceVolume,
  voicePitch,
  wakeWordSensitivity,
  wakeWord,
  wakeWordEnabled,
  config
}) {
  const prevTtsSidRef = useRef(config.ttsSid);
  const voiceDebounceRef = useRef(null);
  const isInitialVoiceMountRef = useRef(true);

  useEffect(() => {
    if (isInitialVoiceMountRef.current) {
      isInitialVoiceMountRef.current = false;
      prevTtsSidRef.current = config.ttsSid;
      return;
    }

    if (voiceDebounceRef.current) {
      clearTimeout(voiceDebounceRef.current);
    }

    voiceDebounceRef.current = setTimeout(async () => {
      try {
        localStorage.setItem('familia_voice_vol', String(voiceVolume));
        localStorage.setItem('familia_voice_pitch', String(voicePitch));
        localStorage.setItem('familia_wakeword_sens', String(wakeWordSensitivity));
        localStorage.setItem('familia_wakeword', wakeWord || '');
        localStorage.setItem('familia_wakeword_enabled', wakeWordEnabled ? 'true' : 'false');

        if (config.ttsSid !== undefined) {
          localStorage.setItem('familia_tts_sid', String(config.ttsSid));
          if (config.ttsSid !== prevTtsSidRef.current) {
            prevTtsSidRef.current = config.ttsSid;
            if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
              await window.go.handlers.SettingsHandler.SaveConfig(config);
            }
          }
        }
      } catch (err) {
        console.warn('[Settings] Failed debounced voice auto-save:', err);
      }
    }, 400);

    return () => {
      if (voiceDebounceRef.current) {
        clearTimeout(voiceDebounceRef.current);
      }
    };
  }, [voiceVolume, voicePitch, wakeWordSensitivity, wakeWord, wakeWordEnabled, config.ttsSid]);
}

