'use client';

import { useEffect, useState } from 'react';

type NodeId = 'win-pc' | 'mac-laptop' | 'android-pocket' | 'android-tablet' | 'audio-server';

interface MeshNode {
  id: NodeId;
  code: string;
  title: string;
  device: string;
  badge: string;
  specs: string[];
  // Percentage coordinates inside the 1000x520 desktop stage
  x: number;
  y: number;
}

interface MeshEdge {
  id: string;
  from: NodeId;
  to: NodeId;
  kind: 'quadratic' | 'cubic';
  p0: [number, number];
  c1: [number, number];
  c2?: [number, number];
  p1: [number, number];
  d: string;
}

interface Scenario {
  id: string;
  step: string;
  label: string;
  title: string;
  command: string;
  summary: string;
  sourceNodes: NodeId[];
  destinationNodes: NodeId[];
  activeEdges: string[];
  packets: { edgeId: string; reverse?: boolean }[];
}

const NODES: MeshNode[] = [
  {
    id: 'win-pc',
    code: 'NODE 01',
    title: 'Workstation',
    device: 'Familia-PC · Windows',
    badge: 'llama-server',
    specs: ['Documents/Familia/memory/', 'Focus Folder · Ghost Mode'],
    x: 17,
    y: 22,
  },
  {
    id: 'mac-laptop',
    code: 'NODE 02',
    title: 'Studio Laptop',
    device: 'Familia-PC · macOS / Linux',
    badge: 'Wails + 2D PNGTuber',
    specs: ['Skill Catalog · MCP Servers', 'Whisper + Piper Local'],
    x: 17,
    y: 66,
  },
  {
    id: 'android-pocket',
    code: 'NODE 03',
    title: 'Pocket Node',
    device: 'Familia-Android · Mobile',
    badge: 'LiteRT-LM',
    specs: ['vosk-android Wake Word', 'CameraX · Local Memory'],
    x: 83,
    y: 22,
  },
  {
    id: 'android-tablet',
    code: 'NODE 04',
    title: 'Companion Tab',
    device: 'Familia-Android · Peer',
    badge: 'On-Device / Cloud',
    specs: ['workspace memory/', 'Auto-Distill Idle Sync'],
    x: 83,
    y: 66,
  },
  {
    id: 'audio-server',
    code: 'GATEWAY',
    title: 'Self-Hosted Audio',
    device: 'server/ · Docker Compose',
    badge: 'sherpa-onnx',
    specs: ['/api/stt & /api/tts (sid)', 'Optional SearXNG Search'],
    x: 50,
    y: 81,
  },
];

// Coordinates in 1000x520 SVG space matching exact node percentages (x*10, y*5.2)
const EDGES: MeshEdge[] = [
  {
    id: 'win-mac',
    from: 'win-pc',
    to: 'mac-laptop',
    kind: 'quadratic',
    p0: [170, 114.4],
    c1: [120, 228.8],
    p1: [170, 343.2],
    d: 'M 170 114.4 Q 120 228.8 170 343.2',
  },
  {
    id: 'win-pocket',
    from: 'win-pc',
    to: 'android-pocket',
    kind: 'quadratic',
    p0: [170, 114.4],
    c1: [500, 62],
    p1: [830, 114.4],
    d: 'M 170 114.4 Q 500 62 830 114.4',
  },
  {
    id: 'win-tablet',
    from: 'win-pc',
    to: 'android-tablet',
    kind: 'cubic',
    p0: [170, 114.4],
    c1: [400, 185],
    c2: [600, 270],
    p1: [830, 343.2],
    d: 'M 170 114.4 C 400 185 600 270 830 343.2',
  },
  {
    id: 'mac-pocket',
    from: 'mac-laptop',
    to: 'android-pocket',
    kind: 'cubic',
    p0: [170, 343.2],
    c1: [400, 270],
    c2: [600, 185],
    p1: [830, 114.4],
    d: 'M 170 343.2 C 400 270 600 185 830 114.4',
  },
  {
    id: 'mac-tablet',
    from: 'mac-laptop',
    to: 'android-tablet',
    kind: 'quadratic',
    // Arches cleanly in the corridor between Tailscale Mesh hub (y=208) and Gateway (y=421)
    p0: [170, 343.2],
    c1: [500, 282],
    p1: [830, 343.2],
    d: 'M 170 343.2 Q 500 282 830 343.2',
  },
  {
    id: 'pocket-tablet',
    from: 'android-pocket',
    to: 'android-tablet',
    kind: 'quadratic',
    p0: [830, 114.4],
    c1: [880, 228.8],
    p1: [830, 343.2],
    d: 'M 830 114.4 Q 880 228.8 830 343.2',
  },
  {
    id: 'pocket-server',
    from: 'android-pocket',
    to: 'audio-server',
    kind: 'quadratic',
    p0: [830, 114.4],
    c1: [695, 310],
    p1: [500, 421.2],
    d: 'M 830 114.4 Q 695 310 500 421.2',
  },
  {
    id: 'tablet-server',
    from: 'android-tablet',
    to: 'audio-server',
    kind: 'quadratic',
    p0: [830, 343.2],
    c1: [680, 412],
    p1: [500, 421.2],
    d: 'M 830 343.2 Q 680 412 500 421.2',
  },
];

const SCENARIOS: Scenario[] = [
  {
    id: 'pairing',
    step: '01',
    label: 'Invite-Code Pairing',
    title: 'Direct Tailscale Trust',
    command: 'pair_node --invite FAM-8492 --mesh tailscale-p2p',
    summary:
      'Workstation sends a short-lived invite code directly to Studio Laptop and Pocket Node—forming encrypted peer links with no central bot server.',
    sourceNodes: ['win-pc'],
    destinationNodes: ['mac-laptop', 'android-pocket'],
    activeEdges: ['win-mac', 'win-pocket'],
    packets: [{ edgeId: 'win-mac' }, { edgeId: 'win-pocket' }],
  },
  {
    id: 'status',
    step: '02',
    label: 'Status Mesh',
    title: 'Live Multi-Node Presence',
    command: 'check_agent_status(peers=["pocket-android", "companion-tab"])',
    summary:
      'Studio Laptop polls active mobile peers across the mesh, checking local model readiness and battery-aware avatar state.',
    sourceNodes: ['mac-laptop'],
    destinationNodes: ['android-pocket', 'android-tablet'],
    activeEdges: ['mac-pocket', 'mac-tablet'],
    packets: [{ edgeId: 'mac-pocket' }, { edgeId: 'mac-tablet' }],
  },
  {
    id: 'delegate',
    step: '03',
    label: 'Task Handoff',
    title: 'Cross-Device Agent Delegation',
    command: 'send_message_to_agent(to="pocket-android", task="Capture whiteboard & save summary")',
    summary:
      'Your PC companion hands a task straight to Pocket Node—tapping CameraX and your phone’s own Markdown memory.',
    sourceNodes: ['win-pc'],
    destinationNodes: ['android-pocket'],
    activeEdges: ['win-pocket'],
    packets: [{ edgeId: 'win-pocket' }],
  },
  {
    id: 'audio',
    step: '04',
    label: 'Audio Gateway',
    title: 'Self-Hosted STT / TTS Boost',
    command: 'POST https://homelab/api/tts -> { sid: 12, lipSync: true }',
    summary:
      'Mobile nodes keep LiteRT-LM & memory local, sending audio clips to self-hosted server/ for Kokoro/Whisper synthesis.',
    sourceNodes: ['android-pocket', 'android-tablet'],
    destinationNodes: ['audio-server'],
    activeEdges: ['pocket-server', 'tablet-server'],
    packets: [{ edgeId: 'pocket-server' }, { edgeId: 'tablet-server' }],
  },
];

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

function easeInOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function evalEdgePoint(edge: MeshEdge, rawT: number, reverse?: boolean): [number, number] {
  const t = reverse ? 1 - rawT : rawT;
  const u = 1 - t;

  if (edge.kind === 'quadratic') {
    const x = u * u * edge.p0[0] + 2 * u * t * edge.c1[0] + t * t * edge.p1[0];
    const y = u * u * edge.p0[1] + 2 * u * t * edge.c1[1] + t * t * edge.p1[1];
    return [x, y];
  }

  const c2 = edge.c2 ?? edge.c1;
  const x =
    u * u * u * edge.p0[0] +
    3 * u * u * t * edge.c1[0] +
    3 * u * t * t * c2[0] +
    t * t * t * edge.p1[0];
  const y =
    u * u * u * edge.p0[1] +
    3 * u * u * t * edge.c1[1] +
    3 * u * t * t * c2[1] +
    t * t * t * edge.p1[1];
  return [x, y];
}

// Scenario timeline inside a 4.2s cycle:
// 0.00 -> 0.55s: Source node lights up pink before dispatching
// 0.55 -> 2.35s: Pink ball(s) travel smoothly from source -> destination
// 2.35 -> 4.20s: Ball arrived -> destination node(s) light up pink
const CYCLE_DURATION = 4.2;
const SEND_START = 0.55;
const ARRIVE_AT = 2.35;

export default function EcosystemSection() {
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [replayCount, setReplayCount] = useState(0);
  const [elapsedInCycle, setElapsedInCycle] = useState(0);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let localElapsed = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      localElapsed += dt;

      if (localElapsed >= CYCLE_DURATION) {
        localElapsed = 0;
        setScenarioIndex((prev) => (prev + 1) % SCENARIOS.length);
      }
      setElapsedInCycle(localElapsed);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [scenarioIndex, replayCount]);

  const activeScenario = SCENARIOS[scenarioIndex];
  const isTravelPhase = elapsedInCycle >= SEND_START && elapsedInCycle < ARRIVE_AT;
  const hasArrived = elapsedInCycle >= ARRIVE_AT;
  const ballProgress = isTravelPhase
    ? easeInOutCubic((elapsedInCycle - SEND_START) / (ARRIVE_AT - SEND_START))
    : hasArrived
      ? 1
      : 0;

  const isNodeLit = (nodeId: NodeId): boolean => {
    const isSource = activeScenario.sourceNodes.includes(nodeId);
    const isDest = activeScenario.destinationNodes.includes(nodeId);
    if (!hasArrived) {
      return isSource;
    }
    return isDest;
  };

  return (
    <section
      id="ecosystem"
      className="relative w-full bg-gray-50 border-t border-gray-200/80 px-6 md:px-14 py-20 md:py-28"
    >
      <div className="max-w-6xl mx-auto">
        {/* TOP: Context Header */}
        <div data-anim="eco-header" className="max-w-3xl mb-10 md:mb-12">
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
        <div
          data-anim="eco-stage"
          className="rounded-3xl border border-gray-200/90 bg-white shadow-[0_24px_80px_-28px_rgba(15,23,42,0.1)] overflow-hidden mb-12 md:mb-14"
        >
          {/* Stage Top Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/70 px-5 py-3.5">
            <span className="text-xs font-mono text-gray-500">
              Tailscale P2P Topology · 5 Ecosystem Nodes
            </span>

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
                      setElapsedInCycle(0);
                      setReplayCount((c) => c + 1);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-mono transition-all cursor-pointer ${
                      selected
                        ? 'bg-gray-950 text-white shadow-xs'
                        : 'bg-white text-gray-600 border border-gray-200/80 hover:border-gray-300 hover:text-gray-950'
                    }`}
                  >
                    <span className={selected ? 'text-pink-300 mr-1' : 'opacity-60 mr-1'}>
                      {sc.step}
                    </span>
                    {sc.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop Interactive SVG + Multi-Node Topology Canvas */}
          <div
            className="relative hidden lg:block h-132.5 w-full overflow-hidden"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          >
            {/* Soft Light-Pink Studio Aura */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 h-72 w-72 rounded-full bg-pink-100/45 blur-3xl"
            />

            {/* SVG Mesh Edges & Ball-Driven Pink Packets */}
            <svg
              viewBox="0 0 1000 520"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full pointer-events-none"
              aria-hidden="true"
            >
              {EDGES.map((edge) => {
                const isActive = activeScenario.activeEdges.includes(edge.id);
                return (
                  <path
                    key={edge.id}
                    d={edge.d}
                    fill="none"
                    stroke={isActive ? '#f472b6' : '#e2e8f0'}
                    strokeWidth={isActive ? 2.25 : 1.25}
                    strokeDasharray={isActive ? '6 6' : '4 5'}
                    strokeOpacity={isActive ? 0.9 : 0.85}
                    className="transition-colors duration-300"
                  />
                );
              })}

              {/* Traveling Pink Balls */}
              {isTravelPhase &&
                activeScenario.packets.map((pkt) => {
                  const edge = EDGES.find((e) => e.id === pkt.edgeId);
                  if (!edge) return null;
                  const [cx, cy] = evalEdgePoint(edge, ballProgress, pkt.reverse);
                  return (
                    <g key={`${activeScenario.id}-${pkt.edgeId}`}>
                      <circle cx={cx} cy={cy} r="9" fill="#fbcfe8" fillOpacity="0.7" />
                      <circle cx={cx} cy={cy} r="4.5" fill="#ec4899" />
                    </g>
                  );
                })}
            </svg>

            {/* Central Mesh Identity Hub */}
            <div className="pointer-events-none absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
              <div className="rounded-2xl border border-gray-200/90 bg-white/95 px-4 py-2.5 text-center backdrop-blur-md shadow-xs">
                <div className="text-[10px] font-mono uppercase tracking-widest text-gray-400">
                  Tailscale P2P Mesh
                </div>
                <div className="text-xs font-semibold text-gray-900 mt-0.5">
                  {activeScenario.title}
                </div>
              </div>
            </div>

            {/* 5 Ecosystem Node Cards */}
            {NODES.map((node) => {
              const lit = isNodeLit(node.id);
              return (
                <div
                  key={node.id}
                  style={{
                    left: `${node.x}%`,
                    top: `${node.y}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 w-56 lg:w-61 rounded-2xl border bg-white/95 p-3.5 backdrop-blur-md transition-all duration-300 ${
                    lit
                      ? 'border-pink-400 shadow-[0_14px_38px_-12px_rgba(244,114,182,0.4)] scale-[1.03] opacity-100'
                      : 'border-gray-200/85 shadow-xs opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`text-[10px] font-mono uppercase tracking-wider ${
                        lit ? 'text-pink-600 font-semibold' : 'text-gray-400'
                      }`}
                    >
                      {node.code}
                    </span>
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-mono transition-colors ${
                        lit
                          ? 'bg-pink-50 text-pink-700 border-pink-200'
                          : 'bg-gray-100 text-gray-600 border-gray-200'
                      }`}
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

          {/* Tablet & Mobile Compact Multi-Node Stack */}
          <div
            className="lg:hidden p-4 space-y-3"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148, 163, 184, 0.3) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            <div className="rounded-xl border border-gray-200 bg-white/95 px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-gray-400">
                Tailscale P2P Mesh
              </span>
              <span className="text-xs font-semibold text-gray-900">
                {activeScenario.title}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {NODES.map((node) => {
                const lit = isNodeLit(node.id);
                return (
                  <div
                    key={node.id}
                    className={`rounded-xl border bg-white p-3 transition-all ${
                      lit
                        ? 'border-pink-400 shadow-sm opacity-100'
                        : 'border-gray-200/80 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`text-[10px] font-mono ${
                          lit ? 'text-pink-600 font-semibold' : 'text-gray-400'
                        }`}
                      >
                        {node.code}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${
                          lit
                            ? 'bg-pink-50 text-pink-700 border-pink-200'
                            : 'bg-gray-100 text-gray-600 border-gray-200'
                        }`}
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
              <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-pink-300">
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
        <div
          data-anim="eco-subhead"
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6"
        >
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
              data-anim="eco-pillar"
              className="rounded-2xl border border-gray-200/90 bg-white p-6 shadow-2xs transition-colors hover:border-gray-300"
            >
              <div className="text-xs font-mono text-pink-600 mb-3">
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
