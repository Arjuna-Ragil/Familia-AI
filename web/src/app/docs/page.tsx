import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Docs & Guide — Project Familia',
  description:
    'Architecture, setup guide, Markdown memory, Tailscale P2P pairing, and developer build instructions for Project Familia.',
};

const GITHUB_URL = 'https://github.com/Arjuna-Ragil/Familia-AI';

export default function DocsPage() {
  return (
    <main className="min-h-screen bg-gray-50 text-gray-900 px-6 md:px-14 py-10 md:py-14">
      <div className="max-w-4xl mx-auto">
        <header className="flex items-center justify-between mb-14">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-950 transition-colors"
          >
            <span>←</span>
            <span>Back to Project Familia</span>
          </Link>
          <Link
            href="/download"
            className="rounded-full bg-gray-950 px-4 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 transition-colors"
          >
            Download
          </Link>
        </header>

        <div className="mb-12">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-gray-500 mb-3">
            Documentation &amp; Architecture
          </p>
          <h1 className="text-4xl md:text-5xl font-black tracking-tight text-gray-950 mb-4">
            Docs &amp; Quick Start
          </h1>
          <p className="text-base md:text-lg text-gray-600 leading-relaxed">
            How <span className="font-medium text-gray-900">Familia</span> runs autonomous companions across desktop, mobile, and self-hosted audio gateways.
          </p>
        </div>

        <div className="space-y-6">
          <section className="rounded-2xl border border-gray-200 bg-white p-6 md:p-8 shadow-xs">
            <h2 className="text-xl font-bold text-gray-950 mb-3">
              1. Quick Setup (Familia-PC)
            </h2>
            <ol className="list-decimal list-inside space-y-2.5 text-sm md:text-base text-gray-600 leading-relaxed">
              <li>
                Download and launch <code className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">Familia-PC</code>, then open{' '}
                <span className="font-medium text-gray-900">Settings → System</span>.
              </li>
              <li>
                Pick your extracted folders for <span className="font-medium text-gray-900">LLM Runner</span> (<code className="font-mono text-xs">llama-server</code>),{' '}
                <span className="font-medium text-gray-900">STT Runner</span> (<code className="font-mono text-xs">whisper-server</code>), and{' '}
                <span className="font-medium text-gray-900">TTS Runner</span> (<code className="font-mono text-xs">piper</code>).
              </li>
              <li>
                Download or select Whisper &amp; Piper voice models right inside the UI, choose an LLM preset, and click{' '}
                <span className="font-medium text-gray-900">Start All</span>—or switch any modality to <span className="font-medium text-gray-900">Cloud API</span> with zero local binaries.
              </li>
            </ol>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-6 md:p-8 shadow-xs">
            <h2 className="text-xl font-bold text-gray-950 mb-3">
              2. Core Architecture
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-gray-600">
              <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-4">
                <h3 className="font-semibold text-gray-900 mb-1">
                  Tailscale P2P Mesh
                </h3>
                <p className="leading-relaxed">
                  Pair PC and Android nodes with short-lived invite codes so agents check live status and delegate tasks directly between devices.
                </p>
              </div>
              <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-4">
                <h3 className="font-semibold text-gray-900 mb-1">
                  Markdown Memory + Auto-Distill
                </h3>
                <p className="leading-relaxed">
                  Stores notes in <code className="font-mono text-xs">profile.md</code>, <code className="font-mono text-xs">topics/&lt;slug&gt;.md</code>, and <code className="font-mono text-xs">daily/YYYY-MM-DD.md</code> with index-first <code className="font-mono text-xs">read_memory</code> retrieval.
                </p>
              </div>
              <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-4">
                <h3 className="font-semibold text-gray-900 mb-1">
                  3D VRM &amp; 2D PNGTuber
                </h3>
                <p className="leading-relaxed">
                  Full <code className="font-mono text-xs">three-vrm</code> lip-sync &amp; eye tracking, or battery-saving 2D PNGTuber mode with <code className="font-mono text-xs">idleBrightness</code> dimming.
                </p>
              </div>
              <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-4">
                <h3 className="font-semibold text-gray-900 mb-1">
                  Skills, MCP &amp; Focus Folder
                </h3>
                <p className="leading-relaxed">
                  Progressive Skill Catalog, <code className="font-mono text-xs">.docx</code>/<code className="font-mono text-xs">.xlsx</code> generation, <code className="font-mono text-xs">ext_skills/</code>, MCP servers, and Ghost Mode (<code className="font-mono text-xs">Win+Alt+H</code>).
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-6 md:p-8 shadow-xs">
            <h2 className="text-xl font-bold text-gray-950 mb-4">
              3. Building from Source
            </h2>
            <div className="space-y-4 text-sm">
              <div>
                <p className="font-semibold text-gray-900 mb-1.5">
                  Desktop (Familia-PC — Go 1.26+, Node.js, Wails CLI)
                </p>
                <pre className="rounded-xl bg-gray-950 text-gray-100 p-4 font-mono text-xs overflow-x-auto">
{`cd Familia-PC
wails dev    # Live development mode
wails build  # Production binary in build/bin/`}
                </pre>
              </div>
              <div>
                <p className="font-semibold text-gray-900 mb-1.5">
                  Android Audio Gateway (server/ — Docker Compose)
                </p>
                <pre className="rounded-xl bg-gray-950 text-gray-100 p-4 font-mono text-xs overflow-x-auto">
{`cd server
docker compose up --build -d`}
                </pre>
              </div>
              <p className="text-xs text-gray-500 pt-1">
                Full documentation and repository source are maintained at{' '}
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-gray-700 hover:text-gray-950"
                >
                  github.com/Arjuna-Ragil/Familia-AI
                </a>
                .
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
