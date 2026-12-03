'use client';

import { useState } from 'react';
import Link from 'next/link';

type AvatarTab = 'vrm' | 'pngtuber';

export default function ExperienceSection() {
  const [avatarTab, setAvatarTab] = useState<AvatarTab>('pngtuber');
  const [isSpeakingSim, setIsSpeakingSim] = useState(false);
  const [isGhostMode, setIsGhostMode] = useState(false);

  return (
    <section
      id="experience"
      className="relative w-full bg-white border-t border-gray-200/80 px-6 md:px-14 py-20 md:py-28"
    >
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <div className="max-w-3xl mb-12">
          <p className="text-xs font-mono uppercase tracking-[0.22em] text-violet-600 mb-3">
            The Companion Experience
          </p>
          <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-black tracking-tight text-gray-950 leading-[1.12] mb-4">
            Built to feel alive on your desk—without getting in your way.
          </h2>
          <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
            Once the local brain and tools are in place, Familia shines in the day-to-day moments: expressive 3D or ultra-light 2D avatars, zero-chrome desktop overlay ergonomics, and instant click-through focus mode.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT CARD: 3D VRM vs 2D PNGTuber Interactive Showcase */}
          <div className="lg:col-span-6 rounded-3xl border border-gray-200/90 bg-gray-50/70 p-6 sm:p-7 flex flex-col justify-between shadow-[0_20px_60px_-28px_rgba(15,23,42,0.08)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <span className="text-xs font-mono uppercase tracking-wider text-gray-500">
                  Dual Avatar Engine
                </span>
                <div className="inline-flex rounded-full border border-gray-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setAvatarTab('pngtuber')}
                    className={`rounded-full px-3 py-1 text-xs font-mono transition-all cursor-pointer ${
                      avatarTab === 'pngtuber'
                        ? 'bg-gray-950 text-white'
                        : 'text-gray-600 hover:text-gray-950'
                    }`}
                  >
                    2D PNGTuber
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarTab('vrm')}
                    className={`rounded-full px-3 py-1 text-xs font-mono transition-all cursor-pointer ${
                      avatarTab === 'vrm'
                        ? 'bg-gray-950 text-white'
                        : 'text-gray-600 hover:text-gray-950'
                    }`}
                  >
                    3D VRM
                  </button>
                </div>
              </div>

              {avatarTab === 'pngtuber' ? (
                <div className="rounded-2xl border border-gray-200 bg-white p-5 mb-5">
                  {/* Interactive PNGTuber Battery-Saver Demo */}
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center rounded-2xl border border-gray-200/80 bg-gradient-to-b from-gray-50 to-gray-100 overflow-hidden">
                      {/* Animated Voice Aura */}
                      {isSpeakingSim && (
                        <span className="absolute h-24 w-24 rounded-full bg-violet-300/40 animate-ping" />
                      )}
                      {/* Stylized Companion Silhouette Avatar */}
                      <div
                        className={`relative flex flex-col items-center transition-all duration-300 ${
                          isSpeakingSim
                            ? 'brightness-100 scale-105 -translate-y-1.5'
                            : 'brightness-75 opacity-60 scale-100'
                        }`}
                      >
                        <div className="h-14 w-14 rounded-full bg-gray-900 flex items-center justify-center text-white font-mono text-xs shadow-sm">
                          {isSpeakingSim ? '^ ◡ ^' : '• ‿ •'}
                        </div>
                        <div className="mt-1.5 h-8 w-16 rounded-t-2xl bg-violet-500/85" />
                      </div>
                      <span className="absolute bottom-2 left-2 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-mono text-gray-600 border border-gray-200">
                        {isSpeakingSim ? 'Speaking · 100%' : 'idleBrightness'}
                      </span>
                    </div>

                    <div className="flex-1 space-y-3 text-center sm:text-left">
                      <div>
                        <div className="text-xs font-mono text-emerald-700 font-semibold">
                          Battery-Saver Mode
                        </div>
                        <h3 className="text-lg font-bold text-gray-950">
                          Low GPU/CPU footprint on laptops &amp; phones
                        </h3>
                      </div>
                      <p className="text-xs text-gray-600 leading-relaxed">
                        Smoothly dims to your configured <code className="font-mono bg-gray-100 px-1 rounded">idleBrightness</code> while idle, then lights up with voice-reactive bounce while speaking. Supports custom image import &amp; <code className="font-mono bg-gray-100 px-1 rounded">default.png</code> fallback.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsSpeakingSim((prev) => !prev)}
                        className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-mono transition-all cursor-pointer ${
                          isSpeakingSim
                            ? 'bg-violet-600 text-white shadow-sm'
                            : 'bg-gray-950 text-white hover:bg-gray-800'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSpeakingSim ? 'bg-white animate-pulse' : 'bg-emerald-400'
                          }`}
                        />
                        {isSpeakingSim ? 'Stop Speaking Sim' : 'Simulate Voice Bounce'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-gray-200 bg-white p-5 mb-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                    <div>
                      <div className="text-xs font-mono text-violet-600 font-semibold">
                        Three.js + @pixiv/three-vrm
                      </div>
                      <h3 className="text-lg font-bold text-gray-950">
                        Real-time 3D VRM Companion
                      </h3>
                    </div>
                    <Link
                      href="/charlotte"
                      className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3.5 py-1.5 text-xs font-mono text-gray-800 hover:bg-gray-100 transition-colors w-fit"
                    >
                      <span>Open 3D Sandbox</span>
                      <span>↗</span>
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    {[
                      { k: 'Audio Lip-Sync', v: 'Real-time mouth shapes synced to TTS playback' },
                      { k: 'Eye Tracking', v: 'Natural lookAt cursor & ambient glances' },
                      { k: 'Procedural Idle', v: 'Subtle breathing, sway & periodic blinking' },
                      { k: 'Custom .vrm', v: 'Import your own VRM characters across PC & Mobile' },
                    ].map((feat) => (
                      <div
                        key={feat.k}
                        className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-3"
                      >
                        <div className="font-semibold text-gray-950 mb-0.5">{feat.k}</div>
                        <div className="text-[11px] text-gray-600 leading-snug">{feat.v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs font-mono text-gray-500 pt-2 border-t border-gray-200/80">
              <span>Available on Familia-PC &amp; Familia-Android</span>
              <span className="text-gray-900">Hot-switchable</span>
            </div>
          </div>

          {/* RIGHT CARD: Familia-PC Desktop Overlay & Ghost Mode Simulator */}
          <div className="lg:col-span-6 rounded-3xl border border-gray-200/90 bg-gray-50/70 p-6 sm:p-7 flex flex-col justify-between shadow-[0_20px_60px_-28px_rgba(15,23,42,0.08)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <span className="text-xs font-mono uppercase tracking-wider text-gray-500">
                  Desktop Companion UX (Familia-PC)
                </span>
                <button
                  type="button"
                  onClick={() => setIsGhostMode((prev) => !prev)}
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-mono transition-all cursor-pointer border ${
                    isGhostMode
                      ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <span>{isGhostMode ? 'Ghost Mode: ON' : 'Toggle Ghost Mode'}</span>
                  <kbd className="rounded bg-black/10 px-1.5 py-0.5 text-[10px]">
                    Win+Alt+H
                  </kbd>
                </button>
              </div>

              {/* Mini Interactive Desktop Screen Mockup */}
              <div className="relative rounded-2xl border border-gray-200 bg-white p-4 h-48 overflow-hidden mb-5">
                {/* Simulated Background IDE / Code Window */}
                <div className="rounded-xl border border-gray-200/80 bg-gray-50 p-3 h-full font-mono text-[11px] text-gray-500 flex flex-col justify-between">
                  <div className="flex items-center justify-between border-b border-gray-200/70 pb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-gray-300" />
                      <span className="h-2 w-2 rounded-full bg-gray-300" />
                      <span className="h-2 w-2 rounded-full bg-gray-300" />
                      <span className="ml-2 text-gray-400">main.go — Focus Folder</span>
                    </div>
                    <span className="text-[10px] text-emerald-600">
                      {isGhostMode ? 'Clicks pass cleanly to editor' : 'Overlay interactive'}
                    </span>
                  </div>
                  <div className="space-y-1 text-gray-400">
                    <div>func main() {'{'}</div>
                    <div className="pl-4">mesh := p2p.ConnectTailscale(&quot;FAM-8492&quot;)</div>
                    <div className="pl-4">agent.StartCompanion(mesh)</div>
                    <div>{'}'}</div>
                  </div>
                  <div className="text-[10px] text-gray-400">
                    Hotkey: Win+Alt+H (Windows) · Cmd+Option+H (macOS)
                  </div>
                </div>

                {/* Floating Frameless Companion Overlay */}
                <div
                  className={`absolute right-4 bottom-3 rounded-2xl border px-3.5 py-2.5 backdrop-blur-md transition-all duration-300 ${
                    isGhostMode
                      ? 'border-dashed border-violet-400/70 bg-white/35 opacity-55 pointer-events-none scale-95'
                      : 'border-gray-200 bg-white/95 shadow-lg opacity-100 scale-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-950 text-white flex items-center justify-center font-mono text-[10px]">
                      AI
                    </div>
                    <div>
                      <div className="text-xs font-bold text-gray-950">
                        {isGhostMode ? 'Ghost / Click-Through' : 'Always-On-Top Overlay'}
                      </div>
                      <div className="text-[10px] font-mono text-gray-500">
                        {isGhostMode ? 'Input passes through' : 'Frameless · Transparent'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3 Ergonomic Desktop UX Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-gray-200/80 bg-white p-3">
                  <div className="font-bold text-gray-950 mb-1">Frameless Overlay</div>
                  <p className="text-[11px] text-gray-600 leading-snug">
                    Transparent always-on-top window with zero clunky borders.
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200/80 bg-white p-3">
                  <div className="font-bold text-gray-950 mb-1">Ghost Click-Through</div>
                  <p className="text-[11px] text-gray-600 leading-snug">
                    Work or game right underneath her with <code className="font-mono">Win+Alt+H</code>.
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200/80 bg-white p-3">
                  <div className="font-bold text-gray-950 mb-1">Instant Stop Abort</div>
                  <p className="text-[11px] text-gray-600 leading-snug">
                    Cleanly aborts LLM, tool loops, and TTS while keeping your prompt.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-mono text-gray-500 pt-4 mt-5 border-t border-gray-200/80">
              <span>Zero external Docker needed on PC</span>
              <span className="text-gray-900">Pure Go + Wails v2</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
