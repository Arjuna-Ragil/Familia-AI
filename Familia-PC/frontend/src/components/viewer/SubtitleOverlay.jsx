export default function SubtitleOverlay({
  displayedText = '',
  isLoading = false,
  isRecording = false,
  isLooking = false,
  characterName = 'Familia',
  hasInputBar = false
}) {
  if (!displayedText && !isLoading && !isRecording && !isLooking) return null;

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 ${
        hasInputBar ? 'bottom-18' : 'bottom-6'
      } w-max max-w-md px-3 py-1.5 text-center z-20 pointer-events-none transition-all duration-150`}
    >
      <div className="px-3.5 py-2 rounded-2xl bg-black/65 backdrop-blur-md border border-white/15 shadow-lg max-h-40 overflow-y-auto">
        <p className="text-sm leading-relaxed font-sans font-medium text-white">
          {isLooking ? (
            <span className="animate-pulse opacity-85 text-emerald-300">{characterName} is looking...</span>
          ) : isRecording ? (
            <span className="animate-pulse opacity-80">{characterName} is listening...</span>
          ) : isLoading ? (
            <span className="animate-pulse opacity-80">{characterName} is thinking...</span>
          ) : (
            displayedText
          )}
        </p>
      </div>
    </div>
  );
}
