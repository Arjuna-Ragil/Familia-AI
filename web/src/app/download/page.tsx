import Link from 'next/link';
import type { Metadata } from 'next';
import LatestReleaseBuilds from '@/components/LatestReleaseBuilds';

export const metadata: Metadata = {
  title: 'Download — Project Familia',
  description:
    'Direct downloads for Familia-PC (Windows, macOS, Linux), plus optional local AI engines and Familia-Android setup.',
};

const localEngines = [
  {
    role: 'LLM Runner',
    name: 'llama.cpp (llama-server)',
    url: 'https://github.com/ggml-org/llama.cpp/releases',
    detail: 'Local GGUF inference matching your OS and GPU.',
  },
  {
    role: 'Speech-to-Text',
    name: 'whisper.cpp (whisper-server)',
    url: 'https://github.com/ggml-org/whisper.cpp/releases',
    detail: 'Offline local transcription engine.',
  },
  {
    role: 'Text-to-Speech',
    name: 'Piper (OHF-Voice/piper1-gpl)',
    url: 'https://github.com/Arjuna-Ragil/Familia-AI/releases',
    detail: 'Pre-compiled C++ binary mirrored in Familia Releases for VCTK & LibriTTS-R voices.',
  },
  {
    role: 'Web Search (Optional)',
    name: 'SearXNG',
    url: 'https://github.com/searxng/searxng',
    detail: 'Optional private web_search backend. Built-in web_fetch works with zero setup.',
  },
];

export default function DownloadPage() {
  return (
    <main className="min-h-screen bg-gray-50 text-gray-900 px-6 md:px-14 py-10 md:py-14">
      <div className="max-w-5xl mx-auto">
        <header className="flex items-center justify-between mb-14">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-950 transition-colors"
          >
            <span>←</span>
            <span>Back to Project Familia</span>
          </Link>
          <Link
            href="/docs"
            className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-xs font-mono text-gray-700 hover:border-gray-300 transition-colors"
          >
            Docs &amp; Guide →
          </Link>
        </header>

        <div className="mb-10">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-gray-500 mb-3">
            Releases &amp; Engines
          </p>
          <h1 className="text-4xl md:text-5xl font-black tracking-tight text-gray-950 mb-4">
            Download Familia
          </h1>
          <p className="text-base md:text-lg text-gray-600 max-w-2xl leading-relaxed">
            Download the latest <code className="font-mono text-sm bg-gray-100 px-1.5 py-0.5 rounded">Familia-PC</code> build directly below, then configure local AI engines or Cloud APIs inside{' '}
            <span className="font-medium text-gray-900">Settings → System</span>.
          </p>
        </div>

        <LatestReleaseBuilds />

        <section className="rounded-2xl border border-gray-200 bg-white p-6 md:p-8 shadow-xs mb-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="text-xl font-bold text-gray-950">
                Optional Local AI Engines
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Skip these if you plan to use Cloud APIs (OpenAI-compatible, Gemini, ElevenLabs) in Settings.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {localEngines.map((engine) => (
              <a
                key={engine.role}
                href={engine.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-xl border border-gray-200/90 bg-gray-50/70 p-4 hover:bg-white hover:border-pink-200 transition-all"
              >
                <div className="text-[11px] font-mono uppercase tracking-wider text-pink-600 mb-1">
                  {engine.role}
                </div>
                <div className="font-semibold text-gray-900 group-hover:text-black flex items-center justify-between">
                  <span>{engine.name}</span>
                  <span className="text-gray-400 group-hover:translate-x-0.5 transition-transform">
                    ↗
                  </span>
                </div>
                <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
                  {engine.detail}
                </p>
              </a>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-dashed border-gray-300 bg-white/70 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-pink-700 bg-pink-50 border border-pink-200 px-2.5 py-0.5 rounded-full mb-2">
              Experimental · Mobile
            </div>
            <h3 className="text-lg font-bold text-gray-950">Familia-Android</h3>
            <p className="text-sm text-gray-600 mt-1">
              Build directly from <code className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">Familia-Android/</code> in Android Studio (<code className="font-mono text-xs">arm64-v8a</code>, <code className="font-mono text-xs">minSdk 24</code>) with on-device LiteRT-LM.
            </p>
          </div>
          <Link
            href="/docs"
            className="shrink-0 rounded-full border border-gray-200 bg-white px-5 py-2.5 text-sm font-semibold text-gray-900 hover:border-gray-300 transition-colors"
          >
            Read Setup Guide
          </Link>
        </section>
      </div>
    </main>
  );
}
