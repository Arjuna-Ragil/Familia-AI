export default function ChangingOverlay({ loadingState = 'hidden' }) {
  if (loadingState === 'hidden') return null;

  return (
    <div className="absolute inset-0 z-50 pointer-events-none flex flex-col justify-center overflow-hidden">
      <div
        className={`w-full h-full bg-white/95 backdrop-blur-md flex flex-row items-center justify-center gap-8
          ${loadingState === 'entering' ? '-translate-x-full transition-none' : ''}
          ${loadingState === 'loading' ? 'translate-x-0 transition-transform duration-700 ease-out' : ''}
          ${loadingState === 'exiting' ? 'translate-x-full transition-transform duration-700 ease-in' : ''}
        `}
      >
        <span className="text-gray-800 text-5xl font-black italic tracking-widest uppercase">Loading...</span>
      </div>
    </div>
  );
}

