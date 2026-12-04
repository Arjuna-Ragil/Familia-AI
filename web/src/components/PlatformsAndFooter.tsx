import Link from 'next/link';

const GITHUB_URL = 'https://github.com/Arjuna-Ragil/Familia-AI';

const PLATFORM_MATRIX = [
  {
    capability: 'Framework & UI',
    pc: 'Go + Wails v2, React 19, Vite, Tailwind CSS v4',
    android: 'Kotlin, Jetpack Compose, Material 3',
  },
  {
    capability: 'Avatar Rendering',
    pc: '3D VRM (three-vrm) & 2D PNGTuber',
    android: '3D VRM (WebView) & 2D PNGTuber',
  },
  {
    capability: 'LLM Inference',
    pc: 'Built-in llama-server (llama.cpp) or Cloud API',
    android: 'On-device LiteRT-LM (.litertlm / .task) or Cloud API',
  },
  {
    capability: 'Wake Word & STT',
    pc: 'vosk-browser + whisper-server or Cloud STT',
    android: 'Offline vosk-android + VAD → remote server/ (/api/stt)',
  },
  {
    capability: 'TTS Engine',
    pc: 'Built-in piper CLI (UK/US/VCTK/LibriTTS-R) or Cloud',
    android: 'Remote server/ (/api/tts with sid) + native lip-sync',
  },
  {
    capability: 'Long-Term Memory',
    pc: 'Documents/Familia/memory/ + auto-distill',
    android: 'Local workspace memory/ + auto-distill',
  },
  {
    capability: 'Vision & Tools',
    pc: 'Skill Catalog, Focus Folder, .docx/.xlsx, Screenshot, Webcam, MCP',
    android: 'CameraX capture, Gallery attach, SearXNG, P2P messaging',
  },
  {
    capability: 'Networking',
    pc: 'Tailscale HTTP P2P Node',
    android: 'Tailscale HTTP P2P Node',
  },
];

const CREDITS = [
  { name: 'llama.cpp', url: 'https://github.com/ggml-org/llama.cpp' },
  { name: 'whisper.cpp', url: 'https://github.com/ggml-org/whisper.cpp' },
  { name: 'Piper TTS', url: 'https://github.com/OHF-Voice/piper1-gpl' },
  { name: 'LiteRT-LM', url: 'https://github.com/google-ai-edge/LiteRT-LM' },
  { name: 'Vosk', url: 'https://github.com/alphacephei/vosk-api' },
  { name: 'Wails v2', url: 'https://github.com/wailsapp/wails' },
  { name: 'Three.js', url: 'https://github.com/mrdoob/three.js' },
  { name: '@pixiv/three-vrm', url: 'https://github.com/pixiv/three-vrm' },
  { name: 'sherpa-onnx', url: 'https://github.com/k2-fsa/sherpa-onnx' },
  { name: 'SearXNG', url: 'https://github.com/searxng/searxng' },
];

export default function PlatformsAndFooter() {
  return (
    <>
      {/* Platform Breakdown Matrix */}
      <section
        id="platforms"
        className="relative w-full bg-gray-50 border-t border-gray-200/80 px-6 md:px-14 py-20 md:py-24"
      >
        <div className="max-w-6xl mx-auto">
          <div
            data-anim="plat-header"
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
          >
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.22em] text-gray-500 mb-3">
                Monorepo Architecture
              </p>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-gray-950">
                Desktop, Mobile, and Audio Gateway.
              </h2>
            </div>
            <p className="text-sm text-gray-600 max-w-md">
              <code className="font-mono text-xs bg-white border border-gray-200 px-1.5 py-0.5 rounded">Familia-PC/</code> ships standalone,{' '}
              <code className="font-mono text-xs bg-white border border-gray-200 px-1.5 py-0.5 rounded">Familia-Android/</code> brings local Pocket AI, and{' '}
              <code className="font-mono text-xs bg-white border border-gray-200 px-1.5 py-0.5 rounded">server/</code> powers optional mobile STT/TTS.
            </p>
          </div>

          <div
            data-anim="plat-table"
            className="rounded-3xl border border-gray-200/90 bg-white overflow-hidden shadow-xs"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-170">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-mono uppercase tracking-wider text-gray-500">
                    <th className="py-3.5 px-5 font-semibold w-48">Capability</th>
                    <th className="py-3.5 px-5 font-semibold text-gray-900">
                      Familia-PC (Desktop)
                    </th>
                    <th className="py-3.5 px-5 font-semibold text-gray-900">
                      Familia-Android (Mobile · Experimental)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {PLATFORM_MATRIX.map((row) => (
                    <tr key={row.capability} className="hover:bg-gray-50/60 transition-colors">
                      <td className="py-3.5 px-5 font-semibold text-gray-900 whitespace-nowrap">
                        {row.capability}
                      </td>
                      <td className="py-3.5 px-5 text-gray-600">{row.pc}</td>
                      <td className="py-3.5 px-5 text-gray-600">{row.android}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Final CTA Banner */}
          <div
            data-anim="plat-cta"
            className="mt-14 rounded-3xl bg-gray-950 text-white p-8 sm:p-10 md:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8 shadow-xl shadow-black/10"
          >
            <div className="max-w-xl">
              <p className="text-xs font-mono uppercase tracking-[0.22em] text-gray-400 mb-2.5">
                Start Your Ecosystem
              </p>
              <h3 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight leading-tight mb-3">
                Ready to put Familia on your devices?
              </h3>
              <p className="text-sm sm:text-base text-gray-300 leading-relaxed">
                Download the latest <code className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">Familia-PC</code> release for Windows, macOS, or Linux—or build from source alongside Android and Docker audio services.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href="/download"
                className="inline-flex items-center justify-center rounded-full bg-white text-gray-950 px-7 py-3.5 text-sm font-bold hover:bg-gray-100 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                Download Releases
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center justify-center rounded-full border border-white/25 bg-white/10 text-white px-7 py-3.5 text-sm font-semibold hover:bg-white/15 transition-all"
              >
                Docs &amp; Guide
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Open Source Stack & Footer */}
      <footer className="w-full bg-white border-t border-gray-200/80 px-6 md:px-14 py-12">
        <div className="max-w-6xl mx-auto">
          <div className="mb-8">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-gray-400 mb-3">
              Powered By Open Source
            </div>
            <div className="flex flex-wrap gap-2">
              {CREDITS.map((credit) => (
                <a
                  key={credit.name}
                  data-anim="credit-pill"
                  href={credit.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-gray-200/90 bg-gray-50 px-3 py-1 text-xs font-mono text-gray-600 hover:border-gray-300 hover:bg-white hover:text-gray-950 transition-colors"
                >
                  {credit.name}
                </a>
              ))}
            </div>
          </div>

          <div className="pt-6 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-gray-500">
            <div className="flex items-center gap-2 font-mono">
              <span className="font-bold text-gray-900">PROJECT FAMILIA</span>
              <span>·</span>
              <span>Decentralized Local-First AI Companion Ecosystem</span>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-medium">
              <Link href="/download" className="hover:text-gray-950 transition-colors">
                Download
              </Link>
              <Link href="/docs" className="hover:text-gray-950 transition-colors">
                Docs
              </Link>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-gray-950 transition-colors"
              >
                GitHub ↗
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
