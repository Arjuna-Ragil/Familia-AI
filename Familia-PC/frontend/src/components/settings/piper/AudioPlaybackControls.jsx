export default function AudioPlaybackControls({
  voiceVolume = 1,
  setVoiceVolume,
  voicePitch = 0,
  setVoicePitch
}) {
  return (
    <div className="pt-2.5 border-t border-gray-100 space-y-2.5 text-left">
      <div className="text-xs font-medium text-gray-600">Audio Playback</div>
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
          onChange={(e) => setVoiceVolume?.(parseFloat(e.target.value))}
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
          onChange={(e) => setVoicePitch?.(parseInt(e.target.value, 10))}
          className="w-full accent-black cursor-pointer"
        />
      </div>
    </div>
  );
}
