'use client';

import { useState } from 'react';

type MemoryFileKey = 'profile' | 'topic' | 'daily';
type InferenceMode = 'local' | 'cloud';

const MEMORY_FILES: Record<
  MemoryFileKey,
  { path: string; label: string; badge: string; lines: string[] }
> = {
  profile: {
    path: 'Documents/Familia/memory/profile.md',
    label: 'profile.md',
    badge: 'Always in context (lightweight)',
    lines: [
      '# Communication Profile',
      '',
      '- Prefers concise technical explanations with direct code references.',
      '- Works across Windows workstation (Go / Wails) and Android mobile.',
      '- Keep replies natural and conversational during voice mode.',
    ],
  },
  topic: {
    path: 'Documents/Familia/memory/topics/familia-p2p.md',
    label: 'topics/familia-p2p.md',
    badge: 'Loaded on demand via read_memory',
    lines: [
      '# Topic: Familia P2P Mesh',
      '',
      '- Workstation node paired with Pocket Android over Tailscale.',
      '- Android uses self-hosted server/ gateway for Kokoro / Whisper.',
      '- Prefer local llama-server for coding tasks; Gemini for long vision.',
    ],
  },
  daily: {
    path: 'Documents/Familia/memory/daily/2026-12-03.md',
    label: 'daily/2026-12-03.md',
    badge: 'Auto-distilled after 20s idle',
    lines: [
      '# Daily Log — 2026-12-03',
      '',
      '- Exported familia-intro.vrma animation for landing page hero.',
      '- Reviewed Focus Folder workspace rules and progressive skill tree.',
      '- Delegated whiteboard photo capture to Android node.',
    ],
  },
};

const DISTILL_STAGES = [
  { step: '01', name: '.pending/ JSON', detail: 'Crash-safe turn buffer' },
  { step: '02', name: 'Zero-Token Filter', detail: 'Skips trivial small talk' },
  { step: '03', name: 'Idle Auto-Distill', detail: 'Yields instantly on chat' },
  { step: '04', name: 'read_memory', detail: 'Index-first retrieval' },
];

const STACK_LAYERS: Record<
  InferenceMode,
  {
    subtitle: string;
    privacyTag: string;
    layers: { role: string; engine: string; note: string }[];
  }
> = {
  local: {
    subtitle: 'Runs on your own hardware · Zero external calls',
    privacyTag: '100% Offline Capable',
    layers: [
      {
        role: 'Wake Word',
        engine: 'Vosk (vosk-browser / vosk-android)',
        note: 'Always-listening offline trigger + VAD',
      },
      {
        role: 'Speech-to-Text',
        engine: 'whisper.cpp (whisper-server) / server/',
        note: 'Fast local transcription with downloadable models',
      },
      {
        role: 'LLM Reasoning',
        engine: 'llama.cpp (llama-server) / LiteRT-LM',
        note: 'GGUF on Desktop · .litertlm / .task on Android',
      },
      {
        role: 'Text-to-Speech',
        engine: 'Piper CLI / sherpa-onnx (Kokoro)',
        note: 'VCTK & LibriTTS-R multi-speaker voices + lip-sync',
      },
    ],
  },
  cloud: {
    subtitle: 'Hot-swappable per modality inside Settings → System',
    privacyTag: 'Zero Code Edits Required',
    layers: [
      {
        role: 'Wake Word',
        engine: 'Vosk Offline Trigger',
        note: 'Stays local so mic audio never streams idle',
      },
      {
        role: 'Speech-to-Text',
        engine: 'Cloud STT Endpoint',
        note: 'OpenAI-compatible / custom transcription API',
      },
      {
        role: 'LLM Reasoning',
        engine: 'OpenAI-Compatible / Gemini',
        note: 'Switch models & presets on the fly',
      },
      {
        role: 'Text-to-Speech',
        engine: 'ElevenLabs / Cloud TTS',
        note: 'Expressive neural voice with real-time lip-sync',
      },
    ],
  },
};

export default function LocalBrainSection() {
  const [selectedFile, setSelectedFile] = useState<MemoryFileKey>('profile');
  const [inferenceMode, setInferenceMode] = useState<InferenceMode>('local');

  const activeDoc = MEMORY_FILES[selectedFile];
  const activeStack = STACK_LAYERS[inferenceMode];

  return (
    <section
      id="memory-inference"
      className="relative w-full bg-white border-t border-gray-200/80 px-6 md:px-14 py-20 md:py-28"
    >
      <div className="max-w-6xl mx-auto space-y-20 md:space-y-28">
        {/* ROW 3A: Left Interactive Markdown Memory Diagram — Right Text */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div data-anim="brain-left-a" className="lg:col-span-7 order-2 lg:order-1">
            <div className="rounded-3xl border border-gray-200/90 bg-gray-50/70 p-5 sm:p-6 shadow-[0_20px_60px_-28px_rgba(15,23,42,0.08)]">
              {/* 4-Step Auto-Distill Pipeline */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
                {DISTILL_STAGES.map((stage, idx) => (
                  <div
                    key={stage.step}
                    className={`relative rounded-xl border p-3 ${
                      idx === DISTILL_STAGES.length - 1
                        ? 'border-pink-200 bg-pink-50/50'
                        : 'border-gray-200/90 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-mono text-pink-600 font-semibold">
                        {stage.step}
                      </span>
                      {idx < DISTILL_STAGES.length - 1 && (
                        <span className="hidden sm:inline text-xs text-pink-300 font-mono">
                          →
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-gray-900 leading-snug">
                      {stage.name}
                    </div>
                    <div className="text-[11px] text-gray-500 mt-0.5 leading-tight">
                      {stage.detail}
                    </div>
                  </div>
                ))}
              </div>

              {/* Interactive Markdown File Preview */}
              <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50/80 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(MEMORY_FILES) as MemoryFileKey[]).map((key) => {
                      const active = key === selectedFile;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedFile(key)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-mono transition-colors cursor-pointer ${
                            active
                              ? 'bg-gray-950 text-white'
                              : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300 hover:text-gray-950'
                          }`}
                        >
                          {MEMORY_FILES[key].label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[10px] font-mono text-pink-700 bg-pink-50 border border-pink-200/80 rounded-full px-2.5 py-0.5">
                    {activeDoc.badge}
                  </span>
                </div>

                <div className="p-4 sm:p-5 font-mono text-xs bg-white">
                  <div className="text-[11px] text-gray-400 mb-3 flex items-center justify-between">
                    <span>{activeDoc.path}</span>
                    <span>UTF-8 · Markdown</span>
                  </div>
                  <div className="space-y-1.5 leading-relaxed">
                    {activeDoc.lines.map((line, i) => (
                      <div key={i} className="flex gap-3">
                        <span className="w-4 shrink-0 select-none text-right text-gray-300">
                          {i + 1}
                        </span>
                        <span
                          className={
                            line.startsWith('#')
                              ? 'font-semibold text-pink-600'
                              : line.startsWith('-')
                                ? 'text-gray-700'
                                : 'text-gray-400'
                          }
                        >
                          {line || '\u00A0'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div data-anim="brain-right-a" className="lg:col-span-5 order-1 lg:order-2">
            <p className="text-xs font-mono uppercase tracking-[0.22em] text-gray-500 mb-3">
              Transparent Long-Term Memory
            </p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-gray-950 leading-[1.14] mb-4">
              Plain Markdown memory. Zero heavy vector databases.
            </h2>
            <p className="text-base text-gray-600 leading-relaxed mb-6">
              Instead of locking your memories inside opaque embedding stores, Familia writes clean, human-editable Markdown files right on your drive.
            </p>
            <ul className="space-y-3 text-sm text-gray-600">
              <li className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pink-400" />
                <span>
                  <strong className="text-gray-900">Index-First Retrieval:</strong> Every turn injects only <code className="font-mono text-xs bg-gray-100 px-1 py-0.5 rounded">profile.md</code> and a lightweight index of topic slugs &amp; dates; full notes load on demand via <code className="font-mono text-xs bg-gray-100 px-1 py-0.5 rounded">read_memory</code>.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pink-400" />
                <span>
                  <strong className="text-gray-900">Zero-Token Small-Talk Filter:</strong> Trivial greetings are skipped automatically—never wasting distillation tokens.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pink-400" />
                <span>
                  <strong className="text-gray-900">Instant Yield on Chat:</strong> Background distillation runs when idle and cancels immediately the moment you send a message.
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* ROW 3B: Left Text — Right Interactive Hybrid AI & Voice Stack Switcher */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div data-anim="brain-left-b" className="lg:col-span-5">
            <p className="text-xs font-mono uppercase tracking-[0.22em] text-gray-500 mb-3">
              Hybrid Local &amp; Cloud Stack
            </p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-gray-950 leading-[1.14] mb-4">
              Run 100% on your silicon—or hot-swap to Cloud anytime.
            </h2>
            <p className="text-base text-gray-600 leading-relaxed mb-6">
              Want full offline privacy on your GPU or phone? Run <code className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">llama.cpp</code>, <code className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">whisper.cpp</code>, <code className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">Piper</code>, and <code className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">LiteRT-LM</code>. Need heavy cloud reasoning? Switch any modality right from{' '}
              <span className="font-medium text-gray-900">Settings → System</span>.
            </p>
            <div className="rounded-2xl border border-pink-200/80 bg-pink-50/40 p-4 text-xs text-gray-600 leading-relaxed">
              <span className="font-mono font-semibold text-pink-700 block mb-1">
                No Config Files Required
              </span>
              Select runner folders, download Whisper &amp; Piper voice models inside the UI, or paste an OpenAI-compatible, Gemini, or ElevenLabs endpoint—then click <strong className="text-gray-900">Start All</strong>.
            </div>
          </div>

          <div data-anim="brain-right-b" className="lg:col-span-7">
            <div className="rounded-3xl border border-gray-200/90 bg-gray-50/70 p-5 sm:p-6 shadow-[0_20px_60px_-28px_rgba(15,23,42,0.08)]">
              {/* Mode Toggle Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <div className="text-xs font-mono text-gray-500">
                    {activeStack.subtitle}
                  </div>
                </div>
                <div className="inline-flex rounded-full border border-gray-200 bg-white p-1 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setInferenceMode('local')}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-mono transition-all cursor-pointer ${
                      inferenceMode === 'local'
                        ? 'bg-gray-950 text-white shadow-xs'
                        : 'text-gray-600 hover:text-gray-950'
                    }`}
                  >
                    Local Engines
                  </button>
                  <button
                    type="button"
                    onClick={() => setInferenceMode('cloud')}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-mono transition-all cursor-pointer ${
                      inferenceMode === 'cloud'
                        ? 'bg-gray-950 text-white shadow-xs'
                        : 'text-gray-600 hover:text-gray-950'
                    }`}
                  >
                    Cloud API
                  </button>
                </div>
              </div>

              {/* 4-Layer Pipeline Cards */}
              <div className="space-y-2.5">
                {activeStack.layers.map((layer, index) => (
                  <div
                    key={layer.role}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-gray-200/90 bg-white px-4 py-3.5 transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-pink-200/80 bg-pink-50 text-[11px] font-mono font-semibold text-pink-600">
                        0{index + 1}
                      </span>
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-gray-400">
                          {layer.role}
                        </div>
                        <div className="text-sm font-bold text-gray-950">
                          {layer.engine}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-gray-500 sm:text-right pl-9 sm:pl-0">
                      {layer.note}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between text-[11px] font-mono text-gray-500 px-1">
                <span>Settings → System → Quick Start All</span>
                <span className="text-pink-600 font-semibold">
                  {activeStack.privacyTag}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
