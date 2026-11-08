import { Volume2 } from 'lucide-react';

export default function VoiceSection({
  voiceVolume,
  setVoiceVolume,
  voicePitch,
  setVoicePitch,
  ttsSid = 0,
  onSidChange,
  wakeWordEnabled,
  setWakeWordEnabled,
  wakeWord,
  setWakeWord,
  wakeWordSensitivity,
  setWakeWordSensitivity,
  characterName = 'Familia'
}) {
  const fallbackWakeWord = characterName ? characterName.toLowerCase().split(' ')[0] : 'familia';

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
        <Volume2 size={15} />
        <span>Voice & Audio</span>
      </div>

      <div>
        <div className="flex justify-between items-center text-xs mb-1">
          <span className="font-medium text-gray-700">TTS Audio Volume</span>
          <span className="text-gray-500 font-mono">{Math.round(voiceVolume * 100)}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={voiceVolume}
          onChange={(e) => setVoiceVolume(parseFloat(e.target.value))}
          className="w-full accent-black cursor-pointer"
        />
      </div>

      <div>
        <div className="flex justify-between items-center text-xs mb-1">
          <span className="font-medium text-gray-700">Voice Pitch / Detune</span>
          <span className="text-gray-500 font-mono">{voicePitch}</span>
        </div>
        <input
          type="range"
          min="-600"
          max="600"
          step="25"
          value={voicePitch}
          onChange={(e) => setVoicePitch(parseInt(e.target.value, 10))}
          className="w-full accent-black cursor-pointer"
        />
      </div>

      <div>
        <div className="flex justify-between items-center text-xs mb-1">
          <span className="font-medium text-gray-700">TTS Sound ID (SID)</span>
          <span className="text-gray-500 font-mono">ID: {ttsSid ?? 0}</span>
        </div>
        <input
          type="number"
          min="0"
          step="1"
          value={ttsSid ?? 0}
          onChange={(e) => {
            const val = parseInt(e.target.value, 10);
            if (onSidChange) {
              onSidChange(isNaN(val) ? 0 : Math.max(0, val));
            }
          }}
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-black"
          placeholder="0"
        />
        <p className="text-[11px] text-gray-500 mt-1">Speaker voice model ID for backend TTS (Default: 0).</p>
      </div>

      <div className="pt-2 border-t border-gray-100 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <label className="text-xs font-medium text-gray-700">Wake Word Listening</label>
            <p className="text-[11px] text-gray-500">Automatically start listening when call word is spoken.</p>
          </div>
          <input
            type="checkbox"
            checked={wakeWordEnabled}
            onChange={(e) => setWakeWordEnabled(e.target.checked)}
            className="w-4 h-4 accent-black rounded cursor-pointer"
          />
        </div>

        {wakeWordEnabled && (
          <>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Call Name / Wake Word
              </label>
              <input
                type="text"
                value={wakeWord}
                onChange={(e) => setWakeWord(e.target.value)}
                placeholder={fallbackWakeWord}
                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-black"
              />
              <div className="mt-1 text-[11px] text-gray-500">
                Leave empty to automatically use character name: <span className="font-mono text-gray-700 font-medium">{fallbackWakeWord}</span>
              </div>
            </div>

            <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs space-y-1.5 text-gray-600">
              <div className="font-semibold text-gray-800 text-[11px] tracking-wide uppercase">
                Wake Word Offline Vocabulary Notice
              </div>
              <p className="leading-relaxed text-[11px]">
                The local speech engine (Vosk) uses an offline English vocabulary. Standard English words or common names work best.
              </p>
              <p className="leading-relaxed text-[11px] text-gray-500">
                If your character uses a unique, fantasy, or non-English name (e.g. anime names), Vosk might not recognize it. In that case, you can set a custom English call name below.
              </p>
              <div className="pt-1 flex flex-wrap gap-1.5 items-center text-[11px]">
                <span className="font-medium text-gray-700">Quick suggestions:</span>
                {['assistant', 'computer'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWakeWord(preset)}
                    className="px-2 py-0.5 bg-white border border-gray-200 hover:border-black rounded text-[11px] font-mono text-gray-700 hover:text-black transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="font-medium text-gray-700">Wake Word Sensitivity</span>
                <span className="text-gray-500 font-mono">{Math.round(wakeWordSensitivity * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="0.95"
                step="0.05"
                value={wakeWordSensitivity}
                onChange={(e) => setWakeWordSensitivity(parseFloat(e.target.value))}
                className="w-full accent-black cursor-pointer"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

