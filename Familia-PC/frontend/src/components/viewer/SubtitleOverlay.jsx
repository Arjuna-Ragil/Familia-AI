export default function SubtitleOverlay({
  displayedText = '',
  isLoading = false,
  isRecording = false,
  isLooking = false,
  characterName = 'Familia'
}) {
  if (!displayedText && !isLoading && !isRecording && !isLooking) return null;

  return (
    <div className="absolute bottom-34 left-1/2 -translate-x-1/2 w-7/8 max-w-3xl p-2 text-center pointer-events-none z-10">
      <p
        className="leading-relaxed min-h-24 font-sans font-bold text-white tracking-wide"
        style={{
          textShadow:
            '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0px 2px 0 #000, 2px 0px 0 #000, 0px -2px 0 #000, -2px 0px 0 #000'
        }}
      >
        {isLooking ? (
          <span className="animate-pulse opacity-85 text-emerald-300">{characterName} is looking...</span>
        ) : isRecording ? (
          <span className="animate-pulse opacity-70">{characterName} is listening...</span>
        ) : isLoading ? (
          <span className="animate-pulse opacity-70">{characterName} is thinking...</span>
        ) : (
          displayedText
        )}
      </p>
    </div>
  );
}

