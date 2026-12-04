'use client';

import { useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

type SlideId = 'skills-mcp' | 'proactive' | 'vision' | 'workspace' | 'web-ext';

interface CapabilitySlide {
  id: SlideId;
  step: string;
  tabLabel: string;
  eyebrow: string;
  title: string;
  summary: string;
  bullets: string[];
}

const SLIDES: CapabilitySlide[] = [
  {
    id: 'skills-mcp',
    step: '01',
    tabLabel: 'Skills & MCP Tree',
    eyebrow: 'Progressive Index-Tree Retrieval',
    title: 'Zero context bloat for skills & MCP servers.',
    summary:
      'Most agents dump dozens of tool schemas into every prompt—even for casual chat. Familia keeps the prompt lean by exposing a 3-tool directory tree and loading MCP servers only when triggered.',
    bullets: [
      'Starts with 3 lightweight meta-tools: list_catalog, read_catalog, and call_tool.',
      'Reads SKILL.md SOPs and script parameters on demand only when a task requires them.',
      'External MCP servers stay dormant until @mention, /slash, or keyword triggers (capped at 5 tools/turn).',
    ],
  },
  {
    id: 'proactive',
    step: '02',
    tabLabel: 'Proactive System',
    eyebrow: 'Windows StateTracker & SILENT Gate',
    title: 'Context-aware check-ins that know when to stay quiet.',
    summary:
      'Instead of annoying random pop-ups, Familia samples desktop context silently and evaluates strict guardrails—defaulting to SILENT whenever you are deep in focus.',
    bullets: [
      'Samples foreground app, window title, idle seconds, and battery every 2 minutes into a 30-entry ring buffer.',
      'Enforces a 2-minute post-chat cooldown, active typing/recording locks, and a max 3 unanswered limit.',
      'Can peek via take_screenshot or capture_webcam before deciding to reply SILENT or greet warmly (< 200 chars).',
    ],
  },
  {
    id: 'vision',
    step: '03',
    tabLabel: 'Vision & Docs',
    eyebrow: 'Multimodal Perception & Token Hygiene',
    title: 'Sees your screen, webcam, camera, and office files.',
    summary:
      'Give your companion real visual context across desktop and mobile without letting old images or giant documents blow up your conversation memory.',
    bullets: [
      'Desktop capture via take_screenshot and privacy-gated capture_webcam; live CameraX & gallery on Android.',
      'Native parsing for .docx, .pdf, .pptx, .xlsx, and code/text attachments.',
      'Automatically prunes stale image payloads and caps retained full document blocks in chat history.',
    ],
  },
  {
    id: 'workspace',
    step: '04',
    tabLabel: 'Workspaces',
    eyebrow: 'Personal Home vs Active Focus Folder',
    title: 'One safe home folder, plus any project you point at.',
    summary:
      'Keep personal notes and generated files organized in Documents/Familia, or lock onto any project directory as a sandboxed Focus Folder for coding and document work.',
    bullets: [
      'Strict path sandboxing keeps every read, grep search, and target-block edit inside the active root.',
      'Supports batch move_workspace_item and safe soft-deletion into a recoverable .trash folder.',
      'Built-in Word (.docx) and Excel (.xlsx) generators for structured deliverables.',
    ],
  },
  {
    id: 'web-ext',
    step: '05',
    tabLabel: 'Web & Extensibility',
    eyebrow: 'Private Search & Drop-In Custom Skills',
    title: 'Built-in web fetch, SearXNG search, and custom scripts.',
    summary:
      'Fetch web pages immediately with zero configuration, wire up private SearXNG search, or extend Familia simply by dropping scripts into ext_skills/.',
    bullets: [
      'web_fetch works out of the box without API keys; pair with SearXNG for private web_search.',
      'Drop a SKILL.md + executable (.py, .ps1, .js, .ts, .sh, .exe) into ext_skills/ to register new abilities.',
      'Reloads dynamically into the progressive skill catalog—no Go or app recompilation required.',
    ],
  },
];

function SlideVisual({
  slideId,
  workspaceTab,
  setWorkspaceTab,
}: {
  slideId: SlideId;
  workspaceTab: 'personal' | 'focus';
  setWorkspaceTab: (tab: 'personal' | 'focus') => void;
}) {
  if (slideId === 'skills-mcp') {
    return (
      <div className="space-y-4">
        {/* Context Bloat Comparison */}
        <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
          <div className="text-[11px] font-mono uppercase tracking-wider text-gray-400">
            Prompt Overhead During Casual Chat
          </div>
          <div>
            <div className="flex justify-between text-xs font-mono mb-1">
              <span className="text-gray-500">Traditional Agent (All tools + MCP schemas)</span>
              <span className="text-gray-500">~100% Bloat</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full w-[92%] rounded-full bg-gray-200" />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs font-mono mb-1">
              <span className="text-gray-900 font-semibold">Familia Index Tree (3 Meta-Tools)</span>
              <span className="text-pink-600 font-semibold">Minimal Context</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full w-[16%] rounded-full bg-pink-400" />
            </div>
          </div>
        </div>

        {/* 3-Step Tree Retrieval + Triggered MCP */}
        <div className="rounded-2xl border border-gray-200 bg-white p-4 font-mono text-xs space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-gray-400 border-b border-gray-100 pb-2">
            <span>Progressive Catalog &amp; MCP Flow</span>
            <span className="text-pink-600">On-Demand Only</span>
          </div>
          <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-3">
            <span className="text-gray-900 font-semibold">1. list_catalog(&quot;&quot;)</span>
            <div className="text-gray-600 mt-1 pl-3 border-l-2 border-gray-200 space-y-0.5 text-[11px]">
              <div>├─ workspace-management/ [7 go-tools]</div>
              <div>├─ document-creation/ [.docx, .xlsx]</div>
              <div>├─ familia-network/ [P2P + launcher]</div>
              <div>└─ ext_skills/custom-script/ [.py, .ps1]</div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-2.5">
              <div className="text-gray-900 font-semibold">2. read_catalog(&quot;.../SKILL.md&quot;)</div>
              <div className="text-[11px] text-gray-500 mt-0.5">
                Loads SOP &amp; exact args only when needed
              </div>
            </div>
            <div className="rounded-xl bg-pink-50/70 border border-pink-200/80 p-2.5">
              <div className="text-pink-900 font-semibold">3. @mention → MCP</div>
              <div className="text-[11px] text-pink-700 mt-0.5">
                DynamicToolService (max 5 tools/turn)
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (slideId === 'proactive') {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-gray-400 border-b border-gray-100 pb-2">
          <span>Proactive Heartbeat Decision Pipeline (Windows)</span>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">
            Ring Buffer: 30 samples
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
            <div className="text-[10px] font-mono text-gray-400 mb-1">01 · SAMPLE (2m)</div>
            <div className="font-bold text-gray-900">StateTracker</div>
            <div className="text-[11px] text-gray-600 mt-1 font-mono">
              Process, Window Title, Idle Secs, Battery
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
            <div className="text-[10px] font-mono text-gray-400 mb-1">02 · GUARDRAILS</div>
            <div className="font-bold text-gray-900">Anti-Spam Checks</div>
            <div className="text-[11px] text-gray-600 mt-1 font-mono">
              2m cooldown · !typing · max 3 unanswered
            </div>
          </div>

          <div className="rounded-xl border border-pink-200 bg-pink-50/60 p-3">
            <div className="text-[10px] font-mono text-pink-600 mb-1">03 · EVALUATE</div>
            <div className="font-bold text-gray-950">Optional Peek</div>
            <div className="text-[11px] text-pink-900 mt-1 font-mono">
              take_screenshot / capture_webcam
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div className="rounded-xl border border-gray-200 bg-gray-950 text-gray-100 p-3.5">
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono text-xs font-bold text-gray-300">
                Branch A · SILENT
              </span>
              <span className="text-[10px] font-mono text-gray-400">Default</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              User is deeply focused or recently greeted → LLM replies exact token <code className="text-white">SILENT</code> and stays unobtrusive.
            </p>
          </div>
          <div className="rounded-xl border border-pink-200 bg-pink-50/70 p-3.5">
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono text-xs font-bold text-pink-950">
                Branch B · Speak
              </span>
              <span className="text-[10px] font-mono text-pink-600">&lt; 200 chars</span>
            </div>
            <p className="text-[11px] text-pink-900/80 leading-relaxed">
              Natural context-aware remark delivered smoothly without breaking workflow.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (slideId === 'vision') {
    return (
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <div className="text-[10px] font-mono uppercase tracking-wider text-pink-600 mb-1">
              Desktop Display
            </div>
            <div className="text-sm font-bold text-gray-950 font-mono">
              take_screenshot
            </div>
            <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
              Instant PNG display capture for debugging UI, reading errors, or visual context.
            </p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <div className="text-[10px] font-mono uppercase tracking-wider text-gray-500 mb-1">
              Camera Input
            </div>
            <div className="text-sm font-bold text-gray-950 font-mono">
              Webcam &amp; CameraX
            </div>
            <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
              Privacy-toggled webcam snapshots on PC; native CameraX &amp; gallery attach on Android.
            </p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <div className="text-[10px] font-mono uppercase tracking-wider text-gray-500 mb-1">
              Office &amp; Code
            </div>
            <div className="text-sm font-bold text-gray-950 font-mono">
              Rich Attachments
            </div>
            <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
              Extracts .docx, .pdf, .pptx, .xlsx, plus source code and plain text directly.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-gray-950 text-gray-100 p-4 font-mono text-xs">
          <div className="flex items-center justify-between text-[11px] mb-2">
            <span>Context Window Hygiene (chat.go)</span>
            <span className="text-pink-300">Auto-Managed</span>
          </div>
          <div className="space-y-1 text-[11px] text-gray-300">
            <div>Turn N-2: data:image/jpeg;base64,[PREVIOUS_IMAGE_REMOVED]</div>
            <div>Turn N-1: [Document history budget: max 2 retained docs]</div>
            <div className="text-white font-semibold">
              Turn N  : Active image / screenshot payload kept crisp in context
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (slideId === 'workspace') {
    const isPersonal = workspaceTab === 'personal';
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div className="inline-flex rounded-full border border-gray-200 bg-gray-50 p-1">
            <button
              type="button"
              onClick={() => setWorkspaceTab('personal')}
              className={`rounded-full px-3 py-1 text-xs font-mono transition-colors cursor-pointer ${
                isPersonal
                  ? 'bg-gray-950 text-white'
                  : 'text-gray-600 hover:text-gray-950'
              }`}
            >
              Personal Workspace
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('focus')}
              className={`rounded-full px-3 py-1 text-xs font-mono transition-colors cursor-pointer ${
                !isPersonal
                  ? 'bg-gray-950 text-white'
                  : 'text-gray-600 hover:text-gray-950'
              }`}
            >
              Focus Folder
            </button>
          </div>
          <span className="text-[11px] font-mono text-pink-700 bg-pink-50 border border-pink-200 rounded-full px-2.5 py-0.5">
            Sandboxed Boundary
          </span>
        </div>

        <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-3.5 font-mono text-xs">
          <div className="text-[11px] text-gray-400 mb-2">
            Active Root:{' '}
            <span className="text-gray-900 font-semibold">
              {isPersonal ? 'Documents/Familia/' : 'D:/Projects/YourApp/'}
            </span>
          </div>
          <div className="space-y-1 text-gray-700">
            {isPersonal ? (
              <>
                <div>├─ memory/ (profile.md, topics/, daily/)</div>
                <div>├─ reports/weekly-summary.docx</div>
                <div>├─ sheets/budget-tracker.xlsx</div>
                <div className="text-gray-400">└─ .trash/ (recoverable soft-deletes)</div>
              </>
            ) : (
              <>
                <div>├─ src/ (search_workspace &amp; read_workspace_file)</div>
                <div>├─ internal/ (exact target edit_workspace_file)</div>
                <div>├─ docs/ (batch move_workspace_item)</div>
                <div className="text-gray-400">└─ .trash/ (no destructive rm outside root)</div>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            'list_workspace_files',
            'search_workspace',
            'edit_workspace_file',
            'create_word_document',
            'create_excel_document',
          ].map((tool) => (
            <span
              key={tool}
              className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-mono text-gray-600"
            >
              {tool}
            </span>
          ))}
        </div>
      </div>
    );
  }

  // slideId === 'web-ext'
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
        <div className="text-[11px] font-mono uppercase tracking-wider text-gray-500">
          Private Web Research
        </div>
        <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-3 font-mono text-xs">
          <div className="font-bold text-gray-900">web_fetch(url)</div>
          <div className="text-[11px] text-gray-500 mt-1">
            Works out of the box—no API key or container needed.
          </div>
        </div>
        <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-3 font-mono text-xs">
          <div className="font-bold text-gray-900">SearXNG web_search</div>
          <div className="text-[11px] text-gray-500 mt-1">
            Self-hosted metasearch available on both PC &amp; Android.
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
        <div className="text-[11px] font-mono uppercase tracking-wider text-pink-600">
          Drop-In ext_skills/
        </div>
        <div className="rounded-xl bg-gray-950 text-gray-100 p-3 font-mono text-[11px] space-y-1">
          <div>ext_skills/my-automation/</div>
          <div>├─ SKILL.md <span className="text-pink-300">[SOP]</span></div>
          <div>├─ run.py <span className="text-gray-300">[script]</span></div>
          <div>└─ helper.ps1 <span className="text-gray-300">[script]</span></div>
        </div>
        <p className="text-xs text-gray-600 leading-relaxed">
          Supports <code className="font-mono text-[11px]">.py .ps1 .js .ts .sh .exe</code>. Auto-discovered via <code className="font-mono text-[11px]">list_catalog</code> without recompiling.
        </p>
      </div>
    </div>
  );
}

export default function CapabilitiesCarousel() {
  const slideContentRef = useRef<HTMLDivElement>(null);
  const hasInteractedRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [workspaceTab, setWorkspaceTab] = useState<'personal' | 'focus'>('personal');

  const activeSlide = SLIDES[activeIndex];

  useGSAP(
    () => {
      if (!hasInteractedRef.current || !slideContentRef.current) return;
      gsap.fromTo(
        slideContentRef.current.children,
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
    },
    { scope: slideContentRef, dependencies: [activeIndex] }
  );

  const selectSlide = (idx: number) => {
    hasInteractedRef.current = true;
    setActiveIndex(idx);
  };

  const handlePrev = () => {
    hasInteractedRef.current = true;
    setActiveIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  };

  const handleNext = () => {
    hasInteractedRef.current = true;
    setActiveIndex((prev) => (prev + 1) % SLIDES.length);
  };

  return (
    <section
      id="capabilities"
      className="relative w-full bg-gray-50 border-t border-gray-200/80 px-6 md:px-14 py-20 md:py-28"
    >
      <div className="max-w-6xl mx-auto">
        {/* Header Row */}
        <div
          data-anim="cap-header"
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-[0.22em] text-gray-500 mb-3">
              Under The Hood · Core Capabilities
            </p>
            <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-black tracking-tight text-gray-950 leading-[1.12] mb-4">
              Engineered for real desktop &amp; mobile agency.
            </h2>
            <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
              Every subsystem—from progressive skill trees to proactive guardrails and Focus Folders—is built to stay fast, inspectable, and light on your context window.
            </p>
          </div>

          {/* Prev / Next Controls */}
          <div className="flex items-center gap-2 self-start lg:self-end">
            <span className="text-xs font-mono text-gray-400 mr-2">
              {activeSlide.step} / 0{SLIDES.length}
            </span>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous capability"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:text-gray-950 transition-colors cursor-pointer"
            >
              ←
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next capability"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:text-gray-950 transition-colors cursor-pointer"
            >
              →
            </button>
          </div>
        </div>

        {/* Numbered Pill Navigation */}
        <div className="flex flex-wrap gap-2 mb-6">
          {SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={slide.id}
                data-anim="cap-pill"
                type="button"
                onClick={() => selectSlide(idx)}
                className={`rounded-full px-4 py-2 text-xs font-mono transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gray-950 text-white shadow-xs'
                    : 'bg-white text-gray-600 border border-gray-200/90 hover:border-gray-300 hover:text-gray-950'
                }`}
              >
                <span className={isActive ? 'text-pink-300 mr-1.5' : 'opacity-60 mr-1.5'}>
                  {slide.step}
                </span>
                {slide.tabLabel}
              </button>
            );
          })}
        </div>

        {/* Main Carousel Deck */}
        <div
          data-anim="cap-deck"
          className="rounded-3xl border border-gray-200/90 bg-white p-6 sm:p-8 lg:p-10 shadow-[0_24px_80px_-28px_rgba(15,23,42,0.08)]"
        >
          <div
            ref={slideContentRef}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
          >
            {/* Left Copy */}
            <div className="lg:col-span-5 space-y-5">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-pink-600 mb-2">
                  {activeSlide.eyebrow}
                </div>
                <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-950 leading-snug">
                  {activeSlide.title}
                </h3>
              </div>

              <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
                {activeSlide.summary}
              </p>

              <ul className="space-y-2.5 pt-1">
                {activeSlide.bullets.map((bullet) => (
                  <li key={bullet} className="flex gap-2.5 text-sm text-gray-700 leading-relaxed">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-950" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right Interactive Visual Diagram */}
            <div className="lg:col-span-7 rounded-2xl border border-gray-200/80 bg-gray-50/75 p-4 sm:p-5">
              <SlideVisual
                slideId={activeSlide.id}
                workspaceTab={workspaceTab}
                setWorkspaceTab={setWorkspaceTab}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
