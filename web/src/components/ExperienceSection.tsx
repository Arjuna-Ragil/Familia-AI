'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';

const ExperienceVrmPreview = dynamic(() => import('./ExperienceVrmPreview'), {
  ssr: false,
});

type AvatarMode = '2d' | '3d';

interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

const INITIAL_TODOS: TodoItem[] = [
  { id: '1', text: 'Pick up iced matcha on the way home', done: true },
  { id: '2', text: 'Finish reading chapter 4 before tonight', done: false },
  { id: '3', text: 'Organize photos from last weekend trip', done: false },
  { id: '4', text: 'Movie night at 8:00 PM', done: false },
];

const COMPANION_WIDTH = 248;
const COMPANION_HEIGHT = 368;

export default function ExperienceSection() {
  const desktopRef = useRef<HTMLDivElement>(null);
  const pngBounceRef = useRef<HTMLDivElement>(null);

  // Real-time audio & lip-sync / bounce refs (updated at 60fps without React re-renders)
  const audioLevelRef = useRef<number>(0);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const synthTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);

  // Dragging state refs
  const dragStateRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    startClientX: 0,
    startClientY: 0,
    origX: 48,
    origY: 112,
  });

  const [avatarMode, setAvatarMode] = useState<AvatarMode>('2d');
  const [isDesktop, setIsDesktop] = useState(false);
  const [isGhostMode, setIsGhostMode] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pos, setPos] = useState({ x: 48, y: 112 });

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => {
      setIsDesktop(mq.matches);
      if (!mq.matches) {
        setIsGhostMode(false);
      }
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Interactive background Notepad state (proves click-through in Ghost Mode)
  const [todos, setTodos] = useState<TodoItem[]>(INITIAL_TODOS);
  const [noteText, setNoteText] = useState(
    'Remember to bring headphones tomorrow morning and double-check dinner reservation for Saturday.'
  );
  const [bgNotice, setBgNotice] = useState<string | null>(null);

  const stopVoice = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    if (synthTimerRef.current !== null) {
      window.clearTimeout(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    audioLevelRef.current = 0;
    if (pngBounceRef.current) {
      pngBounceRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
    }
    setIsSpeaking(false);
  }, []);

  // Keyboard shortcut Alt+H to toggle Ghost Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setIsGhostMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Clamp companion position inside desktop bounds on window resize
  useEffect(() => {
    const clampToDesktop = () => {
      const el = desktopRef.current;
      if (!el) return;
      const maxX = Math.max(12, el.clientWidth - COMPANION_WIDTH - 12);
      const maxY = Math.max(12, el.clientHeight - COMPANION_HEIGHT - 12);
      setPos((prev) => ({
        x: Math.min(Math.max(12, prev.x), maxX),
        y: Math.min(Math.max(12, prev.y), maxY),
      }));
    };
    clampToDesktop();
    window.addEventListener('resize', clampToDesktop);
    return () => window.removeEventListener('resize', clampToDesktop);
  }, []);

  // 60fps Audio level & 2D PNGTuber bounce loop
  useEffect(() => {
    if (!isSpeaking) {
      audioLevelRef.current = 0;
      if (pngBounceRef.current) {
        pngBounceRef.current.style.transform = 'translate3d(0, 0, 0) scale(1)';
      }
      return;
    }

    let active = true;
    const startTime = performance.now();

    const tick = (now: number) => {
      if (!active) return;

      let level = 0;
      const analyser = analyserRef.current;
      const freqData = freqDataRef.current;
      const audioEl = audioElRef.current;

      if (analyser && freqData && audioEl && !audioEl.paused) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        const bins = Math.min(32, freqData.length);
        for (let i = 0; i < bins; i++) {
          sum += freqData[i];
        }
        const avg = sum / bins;
        level = Math.min(1, avg / 85);
      } else {
        // Fallback speech-like envelope when test.wav is not yet loaded
        const t = (now - startTime) / 1000;
        const syllable = Math.max(0, Math.sin(t * 11) * 0.55 + Math.sin(t * 17) * 0.35);
        level = Math.min(1, syllable);
      }

      audioLevelRef.current = level;

      if (pngBounceRef.current) {
        const lift = (level * 11).toFixed(2);
        const scale = (1 + level * 0.032).toFixed(4);
        pngBounceRef.current.style.transform = `translate3d(0, -${lift}px, 0) scale(${scale})`;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      active = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, [isSpeaking]);

  // Cleanup audio resources on unmount
  useEffect(() => {
    return () => {
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      if (synthTimerRef.current !== null) {
        window.clearTimeout(synthTimerRef.current);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
  }, []);

  const handleToggleVoice = async () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    try {
      if (!audioElRef.current) {
        const audio = new Audio('/test.wav');
        audio.crossOrigin = 'anonymous';
        audio.addEventListener('ended', () => {
          stopVoice();
        });
        audioElRef.current = audio;
      }

      const audio = audioElRef.current;

      if (!audioCtxRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaElementSource(audio);
        source.connect(analyser);
        analyser.connect(ctx.destination);

        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        freqDataRef.current = new Uint8Array(
          new ArrayBuffer(analyser.frequencyBinCount)
        );
      }

      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }

      audio.currentTime = 0;
      setIsSpeaking(true);
      await audio.play();
    } catch {
      // Graceful fallback if /test.wav has not been added to public/ yet
      setIsSpeaking(true);
      synthTimerRef.current = window.setTimeout(() => {
        stopVoice();
      }, 4200);
    }
  };

  const startDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (isGhostMode) return;
    // Do not hijack clicks on interactive buttons inside the action bar
    if ((e.target as HTMLElement).closest('button')) return;

    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    setIsDragging(true);
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragStateRef.current.active || !desktopRef.current) return;
    const dx = e.clientX - dragStateRef.current.startClientX;
    const dy = e.clientY - dragStateRef.current.startClientY;
    const maxX = Math.max(12, desktopRef.current.clientWidth - COMPANION_WIDTH - 12);
    const maxY = Math.max(12, desktopRef.current.clientHeight - COMPANION_HEIGHT - 12);

    setPos({
      x: Math.min(Math.max(12, dragStateRef.current.origX + dx), maxX),
      y: Math.min(Math.max(12, dragStateRef.current.origY + dy), maxY),
    });
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
  };

  const toggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
    setBgNotice(
      isGhostMode ? 'Clicked straight through Ghost Overlay!' : 'Updated Notepad'
    );
  };

  return (
    <section
      id="experience"
      className="relative w-full bg-white border-t border-gray-200/80 px-6 md:px-14 py-20 md:py-28"
    >
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <div data-anim="exp-header" className="max-w-3xl mb-10 md:mb-12">
          <p className="text-xs font-mono uppercase tracking-[0.22em] text-gray-500 mb-3">
            The Companion Experience
          </p>
          <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-black tracking-tight text-gray-950 leading-[1.12] mb-4">
            <span className="hidden lg:inline">Try the desktop overlay right on this page.</span>
            <span className="lg:hidden">See your companion come alive in 2D or 3D.</span>
          </h2>
          <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
            <span className="hidden lg:inline">
              Drag Charlotte across the workspace, hot-swap between <strong className="font-semibold text-gray-900">2D PNGTuber</strong> and <strong className="font-semibold text-gray-900">3D VRM</strong>, trigger voice playback, or turn on <strong className="font-semibold text-gray-900">Ghost Mode</strong> to click straight through her into the window behind.
            </span>
            <span className="lg:hidden">
              Hot-swap between battery-saving <strong className="font-semibold text-gray-900">2D PNGTuber</strong> and real-time <strong className="font-semibold text-gray-900">3D VRM</strong>, and test audio-synced lip-sync and voice bounce.
            </span>
          </p>
        </div>

        {/* Interactive Stage: Full Desktop Simulator on lg+, Clean Avatar & Lip-Sync Demo on Tablet/Mobile */}
        <div
          data-anim="exp-desktop"
          className="rounded-3xl border border-gray-200/90 bg-white shadow-[0_24px_80px_-28px_rgba(15,23,42,0.12)] overflow-hidden mb-8"
        >
          {isDesktop ? (
            <>
              {/* Simulated OS Top Panel */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200/80 bg-gray-50/90 px-4 sm:px-5 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
                  </div>
                  <span className="text-xs font-mono text-gray-600">
                    Familia-PC · Interactive Overlay Preview
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-mono text-gray-400">
                    {isGhostMode
                      ? 'Overlay click-through active — click behind her!'
                      : 'Drag Charlotte or switch 2D / 3D below'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsGhostMode((prev) => !prev)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-mono transition-all cursor-pointer ${
                      isGhostMode
                        ? 'bg-pink-500 text-white border-pink-500 shadow-xs'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span>{isGhostMode ? 'Ghost Mode: ON' : 'Ghost Mode: OFF'}</span>
                    <kbd
                      className={`rounded px-1.5 py-0.5 text-[10px] ${
                        isGhostMode ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      Alt+H
                    </kbd>
                  </button>
                </div>
              </div>

              {/* Simulated Desktop Canvas */}
              <div
                ref={desktopRef}
                className="relative h-137.5 w-full overflow-hidden select-none bg-linear-to-b from-slate-50 via-gray-50 to-pink-50/35"
              >
                {/* Subtle Architectural Desktop Wallpaper Grid */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-30"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, #cbd5e1 1px, transparent 1px), linear-gradient(to top, #cbd5e1 1px, transparent 1px)',
                    backgroundSize: '48px 48px',
                  }}
                />

                {/* Background Interactive Notepad Window */}
                <div className="absolute left-28 right-8 top-8 bottom-10 rounded-2xl border border-gray-200/90 bg-white/95 shadow-lg backdrop-blur-md flex flex-col overflow-hidden">
                  {/* Notepad Title Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50/80 px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-semibold text-gray-900">Notepad</span>
                      <span className="text-xs text-gray-400">·</span>
                      <span className="text-xs text-gray-500">Weekend Notes.txt</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {bgNotice && (
                        <span className="rounded-full bg-pink-50 border border-pink-200 px-2.5 py-0.5 text-[11px] font-mono text-pink-700">
                          {bgNotice}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Everyday Notepad Content */}
                  <div className="flex-1 p-7 space-y-5 overflow-y-auto text-sm text-gray-700">
                    <div>
                      <h4 className="text-base font-bold text-gray-950 mb-3">
                        Weekend Checklist
                      </h4>
                      <div className="space-y-2 max-w-md">
                        {todos.map((item) => (
                          <label
                            key={item.id}
                            className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/60 px-3.5 py-2.5 hover:border-pink-200 hover:bg-pink-50/30 transition-colors cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={() => toggleTodo(item.id)}
                              className="h-4 w-4 rounded border-gray-300 accent-pink-500 cursor-pointer"
                            />
                            <span
                              className={
                                item.done ? 'line-through text-gray-400' : 'text-gray-800'
                              }
                            >
                              {item.text}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="max-w-lg">
                      <label
                        htmlFor="desktop-notepad-area"
                        className="block text-xs font-medium text-gray-400 mb-1.5"
                      >
                        Quick Notes (type or click here)
                      </label>
                      <textarea
                        id="desktop-notepad-area"
                        rows={3}
                        value={noteText}
                        onChange={(e) => {
                          setNoteText(e.target.value);
                          setBgNotice(
                            isGhostMode
                              ? 'Typing through Ghost Overlay!'
                              : 'Editing Notepad'
                          );
                        }}
                        className="w-full rounded-xl border border-gray-200/90 bg-gray-50/50 p-3 text-sm text-gray-700 leading-relaxed focus:border-pink-300 focus:bg-white focus:outline-none resize-none"
                      />
                    </div>
                  </div>
                </div>

                {/* DRAGGABLE FRAMELESS COMPANION OVERLAY */}
                <div
                  style={{
                    width: `${COMPANION_WIDTH}px`,
                    transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                  }}
                  onPointerDown={startDrag}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className={`absolute left-0 top-0 z-30 flex flex-col items-center transition-opacity duration-300 ${
                    isGhostMode
                      ? 'opacity-45 pointer-events-none'
                      : isDragging
                        ? 'opacity-100 cursor-grabbing'
                        : 'opacity-100 cursor-grab'
                  }`}
                >
                  {isSpeaking && (
                    <div className="mb-1 rounded-full border border-pink-200/90 bg-white/95 px-3 py-1 text-[11px] font-mono text-gray-800 shadow-sm backdrop-blur-md">
                      Speaking ({avatarMode.toUpperCase()})...
                    </div>
                  )}

                  <div className="relative h-70 w-full flex items-end justify-center">
                    {avatarMode === '2d' ? (
                      <div
                        ref={pngBounceRef}
                        className={`relative h-full w-full flex items-end justify-center transition-[filter,opacity] duration-300 ${
                          isSpeaking
                            ? 'brightness-100 opacity-100'
                            : 'brightness-[0.68] opacity-85'
                        }`}
                      >
                        <Image
                          src="/Charlotte.png"
                          alt="Charlotte 2D Desktop Companion"
                          width={360}
                          height={640}
                          className="h-full w-auto object-contain scale-[1.2] origin-bottom pointer-events-none select-none drop-shadow-[0_12px_24px_rgba(15,23,42,0.12)]"
                        />
                      </div>
                    ) : (
                      <div className="h-full w-full">
                        <ExperienceVrmPreview
                          audioLevelRef={audioLevelRef}
                          isSpeaking={isSpeaking}
                        />
                      </div>
                    )}
                  </div>

                  <div className="mt-1 flex items-center gap-1 rounded-full border border-gray-200/90 bg-white/92 px-2 py-1.5 shadow-lg backdrop-blur-md">
                    <span
                      className="px-1.5 text-[11px] font-mono text-gray-400 select-none"
                      title="Drag to move companion"
                    >
                      ⋮⋮
                    </span>

                    <div className="inline-flex rounded-full bg-gray-100 p-0.5">
                      <button
                        type="button"
                        onClick={() => setAvatarMode('2d')}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-mono transition-colors cursor-pointer ${
                          avatarMode === '2d'
                            ? 'bg-gray-950 text-white'
                            : 'text-gray-600 hover:text-gray-950'
                        }`}
                      >
                        2D
                      </button>
                      <button
                        type="button"
                        onClick={() => setAvatarMode('3d')}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-mono transition-colors cursor-pointer ${
                          avatarMode === '3d'
                            ? 'bg-gray-950 text-white'
                            : 'text-gray-600 hover:text-gray-950'
                        }`}
                      >
                        3D
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsGhostMode(true)}
                      className="rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-[11px] font-mono text-gray-700 hover:border-pink-300 hover:text-pink-600 transition-colors cursor-pointer"
                      title="Enable Ghost Click-Through Mode (Alt+H)"
                    >
                      Ghost
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleVoice}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono transition-all cursor-pointer ${
                        isSpeaking
                          ? 'bg-pink-500 text-white shadow-xs'
                          : 'bg-gray-950 text-white hover:bg-gray-800'
                      }`}
                      title={isSpeaking ? 'Instant Stop Abort' : 'Play voice demo (/test.wav)'}
                    >
                      {isSpeaking ? 'Stop' : 'Voice'}
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Tablet & Mobile Simplified Companion View: 2D / 3D Switch + Lip-Sync Demo Only */
            <div className="relative flex flex-col items-center justify-between px-4 py-8 sm:py-10 bg-linear-to-b from-slate-50 via-gray-50 to-pink-50/35 overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-25"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #cbd5e1 1px, transparent 1px), linear-gradient(to top, #cbd5e1 1px, transparent 1px)',
                  backgroundSize: '40px 40px',
                }}
              />

              <div className="relative z-10 mb-2 h-7 flex items-center justify-center">
                {isSpeaking ? (
                  <div className="rounded-full border border-pink-200/90 bg-white/95 px-3 py-1 text-[11px] font-mono text-gray-800 shadow-xs">
                    Speaking ({avatarMode.toUpperCase()})...
                  </div>
                ) : (
                  <span className="text-[11px] font-mono text-gray-400">
                    {avatarMode === '2d' ? '2D PNGTuber · idleBrightness' : '3D VRM · Real-time Lip-Sync'}
                  </span>
                )}
              </div>

              <div className="relative z-10 h-72 sm:h-80 w-62 flex items-end justify-center">
                {avatarMode === '2d' ? (
                  <div
                    ref={pngBounceRef}
                    className={`relative h-full w-full flex items-end justify-center transition-[filter,opacity] duration-300 ${
                      isSpeaking
                        ? 'brightness-100 opacity-100'
                        : 'brightness-[0.68] opacity-85'
                    }`}
                  >
                    <Image
                      src="/Charlotte.png"
                      alt="Charlotte 2D Companion"
                      width={360}
                      height={640}
                      className="h-full w-auto object-contain scale-[1.18] origin-bottom pointer-events-none select-none drop-shadow-[0_12px_24px_rgba(15,23,42,0.12)]"
                    />
                  </div>
                ) : (
                  <div className="h-full w-full">
                    <ExperienceVrmPreview
                      audioLevelRef={audioLevelRef}
                      isSpeaking={isSpeaking}
                    />
                  </div>
                )}
              </div>

              <div className="relative z-10 mt-3 flex items-center gap-1.5 rounded-full border border-gray-200/90 bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur-md">
                <div className="inline-flex rounded-full bg-gray-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setAvatarMode('2d')}
                    className={`rounded-full px-3 py-1 text-xs font-mono transition-colors cursor-pointer ${
                      avatarMode === '2d'
                        ? 'bg-gray-950 text-white'
                        : 'text-gray-600 hover:text-gray-950'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarMode('3d')}
                    className={`rounded-full px-3 py-1 text-xs font-mono transition-colors cursor-pointer ${
                      avatarMode === '3d'
                        ? 'bg-gray-950 text-white'
                        : 'text-gray-600 hover:text-gray-950'
                    }`}
                  >
                    3D
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className={`rounded-full px-3.5 py-1 text-xs font-mono transition-all cursor-pointer ${
                    isSpeaking
                      ? 'bg-pink-500 text-white shadow-xs'
                      : 'bg-gray-950 text-white hover:bg-gray-800'
                  }`}
                >
                  {isSpeaking ? 'Stop' : 'Voice'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 3 Compact Feature Takeaways Below Desktop Simulator */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            data-anim="exp-card"
            className="rounded-2xl border border-gray-200/90 bg-gray-50/70 p-5"
          >
            <div className="text-[11px] font-mono text-pink-600 mb-1.5">
              2D PNGTuber &amp; 3D VRM
            </div>
            <h3 className="text-base font-bold text-gray-950 mb-1">
              Hot-swap fidelity vs battery life
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              Run full Three.js VRM lip-sync &amp; eye tracking on desktop power, or switch in Settings to low-footprint 2D PNGTuber with <code className="font-mono bg-white px-1 rounded">idleBrightness</code> dimming.
            </p>
          </div>
          <div
            data-anim="exp-card"
            className="rounded-2xl border border-gray-200/90 bg-gray-50/70 p-5"
          >
            <div className="text-[11px] font-mono text-pink-600 mb-1.5">
              Ghost Click-Through (Win+Alt+H)
            </div>
            <h3 className="text-base font-bold text-gray-950 mb-1">
              Never blocks your IDE or games
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              Frameless always-on-top overlay turns click-through on a global hotkey (<code className="font-mono bg-white px-1 rounded">Win+Alt+H</code> / <code className="font-mono bg-white px-1 rounded">Cmd+Option+H</code>) so she stays visible without stealing focus.
            </p>
          </div>
          <div
            data-anim="exp-card"
            className="rounded-2xl border border-gray-200/90 bg-gray-50/70 p-5"
          >
            <div className="text-[11px] font-mono text-pink-600 mb-1.5">
              Instant Stop Abort
            </div>
            <h3 className="text-base font-bold text-gray-950 mb-1">
              Full control mid-turn
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              Hit Stop any time to cleanly abort active LLM requests, tool loops, and TTS playback simultaneously while preserving your typed prompt.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
