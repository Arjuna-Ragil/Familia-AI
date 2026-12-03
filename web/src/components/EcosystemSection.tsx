'use client';

import { useEffect, useState } from 'react';

type NodeId = 'win-pc' | 'mac-laptop' | 'android-pocket' | 'android-tablet' | 'audio-server';

interface MeshNode {
  id: NodeId;
  code: string;
  title: string;
  device: string;
  badge: string;
  accent: 'violet' | 'emerald' | 'sky' | 'amber' | 'zinc';
  specs: string[];
  // Percentage coordinates inside the 1000x460 desktop SVG stage
  x: number;
  y: number;
}

interface MeshEdge {
  id: string;
  from: NodeId;
  to: NodeId;
  d: string;
}

interface Scenario {
  id: string;
  step: string;
  label: string;
  title: string;
  command: string;
  summary: string;
  activeNodes: NodeId[];
  activeEdges: string[];
  packetPaths: { edgeId: string; reverse?: boolean }[];
}

const NODES: MeshNode[] = [
  {
    id: 'win-pc',
    code: 'NODE 01',
    title: 'Workstation',
    device: 'Familia-PC · Windows',
    badge: 'llama-server',
    accent: 'violet',
    specs: ['Documents/Familia/memory/', 'Focus Folder · Ghost Mode'],
    x: 18,
    y: 26,
  },
  {
    id: 'mac-laptop',
    code: 'NODE 02',
    title: 'Studio Laptop',
    device: 'Familia-PC · macOS / Linux',
    badge: 'Wails + 2D PNGTuber',
    accent: 'sky',
    specs: ['Skill Catalog · MCP Servers', 'Whisper + Piper Local'],
    x: 18,
    y: 74,
  },
  {
    id: 'android-pocket',
    code: 'NODE 03',
    title: 'Pocket Node',
    device: 'Familia-Android · Mobile',
    badge: 'LiteRT-LM',
    accent: 'emerald',
    specs: ['vosk-android Wake Word', 'CameraX · Local Memory'],
    x: 82,
    y: 24,
  },
  {
    id: 'android-tablet',
    code: 'NODE 04',
    title: 'Companion Tab',
    device: 'Familia-Android · Peer',
    badge: 'On-Device / Cloud',
    accent: 'amber',
    specs: ['workspace memory/', 'Auto-Distill Idle Sync'],
    x: 82,
    y: 74,
  },
  {
    id: 'audio-server',
    code: 'GATEWAY',
    title: 'Self-Hosted Audio',
    device: 'server/ · Docker Compose',
    badge: 'sherpa-onnx',
    accent: 'zinc',
    specs: ['/api/stt & /api/tts (sid)', 'Optional SearXNG Search'],
    x: 50,
    y: 84,
  },
];

// Coordinates in 1000x460 SVG space matching the node percentages above
const EDGES: MeshEdge[] = [
  { id: 'win-mac', from: 'win-pc', to: 'mac-laptop', d: 'M 180 120 Q 145 230 180 340' },
  { id: 'win-pocket', from: 'win-pc', to: 'android-pocket', d: 'M 180 120 Q 500 55 820 110' },
  { id: 'win-tablet', from: 'win-pc', to: 'android-tablet', d: 'M 180 120 C 420 190 580 260 820 340' },
  { id: 'mac-pocket', from: 'mac-laptop', to: 'android-pocket', d: 'M 180 340 C 410 275 590 195 820 110' },
  { id: 'mac-tablet', from: 'mac-laptop', to: 'android-tablet', d: 'M 180 340 Q 500 325 820 340' },
  { id: 'pocket-tablet', from: 'android-pocket', to: 'android-tablet', d: 'M 820 110 Q 855 225 820 340' },
  { id: 'pocket-server', from: 'android-pocket', to: 'audio-server', d: 'M 820 110 Q 680 295 500 386' },
  { id: 'tablet-server', from: 'android-tablet', to: 'audio-server', d: 'M 820 340 Q 660 390 500 386' },
];

const SCENARIOS: Scenario[] = [
  {
    id: 'pairing',
    step: '01',
    label: 'Invite-Code Pairing',
    title: 'Direct Tailscale Trust',
    command: 'pair_node --invite FAM-8492 --mesh tailscale-p2p',
    summary:
      'Pair desktop and mobile nodes with short-lived invite codes. Encrypted peer links form directly—no central bot server in the middle.',
    activeNodes: ['win-pc', 'mac-laptop', 'android-pocket'],
    activeEdges: ['win-pocket', 'win-mac', 'mac-pocket'],
    packetPaths: [
      { edgeId: 'win-pocket' },
      { edgeId: 'mac-pocket' },
    ],
  },
  {
    id: 'status',
    step: '02',
    label: 'Status Mesh',
    title: 'Live Multi-Node Presence',
    command: 'check_agent_status(peers=["workstation", "pocket", "tablet"])',
    summary:
      'Every node broadcasts its active runtime, local LLM availability, and battery-aware avatar state across your private Familia mesh.',
    activeNodes: ['win-pc', 'mac-laptop', 'android-pocket', 'android-tablet'],
    activeEdges: ['win-pocket', 'win-tablet', 'mac-tablet', 'pocket-tablet'],
    packetPaths: [
      { edgeId: 'win-tablet' },
      { edgeId: 'pocket-tablet', reverse: true },
    ],
  },
  {
    id: 'delegate',
    step: '03',
    label: 'Task Handoff',
    title: 'Cross-Device Agent Delegation',
    command: 'send_message_to_agent(to="pocket-android", task="Capture whiteboard & save summary")',
    summary:
      'Your PC companion hands tasks straight to your phone—leveraging CameraX, mobile context, and each device’s own Markdown memory.',
    activeNodes: ['win-pc', 'android-pocket'],
    activeEdges: ['win-pocket'],
    packetPaths: [{ edgeId: 'win-pocket' }],
  },
  {
    id: 'audio',
    step: '04',
    label: 'Audio Gateway',
    title: 'Self-Hosted STT / TTS Boost',
    command: 'POST https://homelab/api/tts -> { sid: 12, lipSync: true }',
    summary:
      'Mobile nodes keep LiteRT-LM & memory local, optionally tapping your self-hosted Docker server/ for Kokoro/Whisper voice synthesis.',
    activeNodes: ['android-pocket', 'android-tablet', 'audio-server'],
    activeEdges: ['pocket-server', 'tablet-server'],
    packetPaths: [
      { edgeId: 'pocket-server' },
      { edgeId: 'tablet-server', reverse: true },
    ],
  },
];

const ACCENT_STYLES: Record<
  MeshNode['accent'],
  { dot: string; ring: string; badge: string; borderActive: string }
> = {
  violet: {
    dot: 'bg-violet-500',
    ring: 'bg-violet-400/30',
    badge: 'bg-violet-50 text-violet-700 border-violet-200/80',
    borderActive: 'border-violet-300 shadow-violet-500/10',
  },
  sky: {
    dot: 'bg-sky-500',
    ring: 'bg-sky-400/30',
    badge: 'bg-sky-50 text-sky-700 border-sky-200/80',
    borderActive: 'border-sky-300 shadow-sky-500/10',
  },
  emerald: {
    dot: 'bg-emerald-500',
    ring: 'bg-emerald-400/30',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    borderActive: 'border-emerald-300 shadow-emerald-500/10',
  },
  amber: {
    dot: 'bg-amber-500',
    ring: 'bg-amber-400/30',
    badge: 'bg-amber-50 text-amber-700 border-amber-200/80',
    borderActive: 'border-amber-300 shadow-amber-500/10',
  },
  zinc: {
    dot: 'bg-gray-700',
    ring: 'bg-gray-400/30',
    badge: 'bg-gray-100 text-gray-700 border-gray-200',
    borderActive: 'border-gray-400 shadow-gray-500/10',
  },
};

const PILLARS = [
  {
    index: '01',
    title: 'Independent Persona & Memory',
    body: 'Each device owns its own identity and plain Markdown memory (profile.md, topics/, daily/). No heavy vector database—just inspectable local files with idle auto-distillation.',
  },
  {
    index: '02',
    title: 'Native Hardware Capabilities',
    body: 'Desktop nodes wield Focus Folder, .docx/.xlsx generation, screenshots, and MCP tools; Android nodes carry on-device LiteRT-LM, offline Vosk wake word, and CameraX.',
  },
  {
    index: '03',
    title: 'Peer-to-Peer Collaboration',
    body: 'Instead of thin terminals mirroring one cloud bot, your devices form a Tailscale P2P mesh—checking live status and delegating real tasks directly between nodes.',
  },
];

export default function EcosystemSection() {
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setScenarioIndex((prev) => (prev + 1) % SCENARIOS.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const activeScenario = SCENARIOS[scenarioIndex];

  return (
    <section
      id="ecosystem"
      className="relative w-full bg-gray-50 border-t border-gray-200/80 px-6 md:px-14 py-20 md:py-28"
    >
      <div className="max-w-6xl mx-auto">
        {/* TOP: Context Header */}
        <div className="max-w-3xl mb-10 md:mb-12">
          <p className="text-xs font-mono uppercase tracking-[0.22em] text-gray-500 mb-3">
            Decentralized By Design
          </p>
          <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-black tracking-tight text-gray-950 leading-[1.12] mb-5">
            Not one cloud bot. A family of agents across your devices.
          </h2>
          <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
            Most AI assistants treat your laptop and phone as thin terminals wired into a single remote brain.{' '}
            <span className="font-medium text-gray-900">Familia</span> flips the model: every machine runs its own autonomous companion with local context and memory, then links them peer-to-peer so they work together as one ecosystem.
          </p>
        </div>

        {/* MIDDLE: Wide Multi-Node Motion-Graphic Stage */}
        <div className="rounded-3xl border border-gray-200/90 bg-white shadow-[0_24px_80px_-28px_rgba(15,23,42,0.1)] overflow-hidden mb-12 md:mb-14">
          {/* Stage Top Control Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/70 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1 text-[11px] font-mono text-gray-700 hover:border-gray-300 transition-colors cursor-pointer"
                title={isPlaying ? 'Pause simulation' : 'Resume simulation'}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isPlaying ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'
                  }`}
                />
                <span>{isPlaying ? 'MESH LIVE' : 'PAUSED'}</span>
              </button>
              <span className="text-xs font-mono text-gray-500 hidden sm:inline">
                Tailscale P2P Topology · 5 Active Ecosystem Nodes
              </span>
            </div>

            {/* Scenario Switcher Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {SCENARIOS.map((sc, idx) => {
                const selected = idx === scenarioIndex;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setScenarioIndex(idx);
                      setIsPlaying(false);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-mono transition-all cursor-pointer ${
                      selected
                        ? 'bg-gray-950 text-white shadow-xs'
                        : 'bg-white text-gray-600 border border-gray-200/80 hover:border-gray-300 hover:text-gray-950'
                    }`}
                  >
                    <span className="opacity-60 mr-1">{sc.step}</span>
                    {sc.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop Interactive SVG + Multi-Node Topology Canvas */}
          <div
            className="relative hidden md:block h-117.5 lg:h-125 w-full overflow-hidden"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          >
            {/* Soft Studio Center Radial Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-72 w-72 rounded-full bg-violet-100/50 blur-3xl"
            />

            {/* SVG Mesh Edges & Animated Packets */}
            <svg
              viewBox="0 0 1000 460"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="meshGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#7c3aed" />
                  <stop offset="50%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#0ea5e9" />
                </linearGradient>
              </defs>

              {EDGES.map((edge) => {
                const isActive = activeScenario.activeEdges.includes(edge.id);
                return (
                  <g key={edge.id}>
                    {/* Base subtle architectural wire */}
                    <path
                      d={edge.d}
                      fill="none"
                      stroke={isActive ? 'url(#meshGlow)' : '#e2e8f0'}
                      strokeWidth={isActive ? 2.5 : 1.35}
                      strokeDasharray={isActive ? '6 6' : '4 5'}
                      strokeOpacity={isActive ? 0.9 : 0.85}
                      className="transition-all duration-500"
                    />
                  </g>
                );
              })}

              {/* Animated Traveling Data Packets on Active Paths */}
              {activeScenario.packetPaths.map((pkt) => {
                const edge = EDGES.find((e) => e.id === pkt.edgeId);
                if (!edge) return null;
                return (
                  <g key={`${activeScenario.id}-${pkt.edgeId}`}>
                    <circle r="7" fill="#7c3aed" fillOpacity="0.22">
                      <animateMotion
                        dur="2.1s"
                        repeatCount="indefinite"
                        path={edge.d}
                        keyPoints={pkt.reverse ? '1;0' : '0;1'}
                        keyTimes="0;1"
                      />
                    </circle>
                    <circle r="3.6" fill="#111827">
                      <animateMotion
                        dur="2.1s"
                        repeatCount="indefinite"
                        path={edge.d}
                        keyPoints={pkt.reverse ? '1;0' : '0;1'}
                        keyTimes="0;1"
                      />
                    </circle>
                  </g>
                );
              })}
            </svg>

            {/* Central Mesh Identity Hub (Explicitly Decentralized P2P) */}
            <div className="pointer-events-none absolute left-1/2 top-[43%] -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
              <div className="rounded-2xl border border-gray-200/90 bg-white/90 px-4 py-2.5 text-center backdrop-blur-md shadow-sm">
                <div className="flex items-center justify-center gap-2 text-[11px] font-mono uppercase tracking-widest text-gray-500">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Tailscale P2P Mesh</span>
                </div>
                <div className="text-xs font-semibold text-gray-900 mt-0.5">
                  {activeScenario.title}
                </div>
              </div>
            </div>

            {/* 5 Ecosystem Node Cards */}
            {NODES.map((node) => {
              const isActive = activeScenario.activeNodes.includes(node.id);
              const style = ACCENT_STYLES[node.accent];
              return (
                <div
                  key={node.id}
                  style={{
                    left: `${node.x}%`,
                    top: `${node.y}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 w-57 lg:w-62 rounded-2xl border bg-white/95 p-3.5 backdrop-blur-md transition-all duration-500 ${
                    isActive
                      ? `${style.borderActive} shadow-lg scale-[1.03] opacity-100`
                      : 'border-gray-200/80 shadow-xs opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2 w-2">
                        {isActive && (
                          <span
                            className={`absolute inline-flex h-full w-full rounded-full ${style.ring} animate-ping`}
                          />
                        )}
                        <span className={`relative inline-flex h-2 w-2 rounded-full ${style.dot}`} />
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">
                        {node.code}
                      </span>
                    </div>
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-mono ${style.badge}`}
                    >
                      {node.badge}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-gray-950 leading-tight">
                    {node.title}
                  </div>
                  <div className="text-[11px] font-mono text-gray-500 mb-2">
                    {node.device}
                  </div>

                  <div className="space-y-1 border-t border-gray-100 pt-2">
                    {node.specs.map((spec) => (
                      <div
                        key={spec}
                        className="text-[11px] text-gray-600 truncate font-mono"
                      >
                        · {spec}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile Compact Multi-Node Stack */}
          <div
            className="md:hidden p-4 space-y-3"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148, 163, 184, 0.3) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            <div className="rounded-xl border border-gray-200 bg-white/90 px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-gray-500">
                Tailscale P2P Mesh
              </span>
              <span className="text-xs font-semibold text-gray-900">
                {activeScenario.title}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {NODES.map((node) => {
                const isActive = activeScenario.activeNodes.includes(node.id);
                const style = ACCENT_STYLES[node.accent];
                return (
                  <div
                    key={node.id}
                    className={`rounded-xl border bg-white p-3 transition-all ${
                      isActive
                        ? `${style.borderActive} shadow-sm`
                        : 'border-gray-200/80 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-gray-500">
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                        {node.code}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${style.badge}`}
                      >
                        {node.badge}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-gray-950">{node.title}</div>
                    <div className="text-[11px] font-mono text-gray-500 mb-1.5">
                      {node.device}
                    </div>
                    <div className="text-[11px] font-mono text-gray-600">
                      {node.specs.join(' · ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Scenario Telemetry Footer Bar */}
          <div className="border-t border-gray-100 bg-gray-950 text-gray-100 px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-emerald-300">
                Step {activeScenario.step}
              </span>
              <code className="font-mono text-xs text-gray-200 truncate">
                {activeScenario.command}
              </code>
            </div>
            <p className="text-xs text-gray-400 md:text-right max-w-xl">
              {activeScenario.summary}
            </p>
          </div>
        </div>

        {/* BOTTOM: Subheading + 3-Column Pillar Breakdown */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-gray-400 mb-1.5">
              Inside Every Node
            </p>
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-950">
              Three foundations powering each autonomous companion.
            </h3>
          </div>
          <span className="text-xs font-mono text-gray-400">
            Desktop · Mobile · Audio Gateway
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PILLARS.map((pillar) => (
            <div
              key={pillar.index}
              className="rounded-2xl border border-gray-200/90 bg-white p-6 shadow-2xs transition-colors hover:border-gray-300"
            >
              <div className="text-xs font-mono text-gray-400 mb-3">
                {pillar.index}
              </div>
              <h3 className="text-lg font-bold text-gray-950 mb-2">
                {pillar.title}
              </h3>
              <p className="text-sm text-gray-600 leading-relaxed">
                {pillar.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
