import { CheckCircle2, Settings, Sparkles } from 'lucide-react';

export default function CompletionStep({
  userName,
  characterName,
  llmSummary,
  sttSummary,
  ttsSummary,
  webSummary
}) {
  const rows = [
    { label: 'Companion & User', value: `${characterName || 'Familia'} • chatting with ${userName || 'User'}` },
    { label: 'AI Brain (LLM)', value: llmSummary },
    { label: 'Voice Input (STT)', value: sttSummary },
    { label: 'Voice Output (TTS)', value: ttsSummary },
    { label: 'Web Access', value: webSummary }
  ];

  return (
    <div className="space-y-4 text-left animate-in fade-in duration-150">
      <div className="flex items-center gap-2">
        <Sparkles size={19} className="text-black" />
        <h3 className="text-lg font-semibold text-gray-900">
          You&apos;re ready to go!
        </h3>
      </div>
      <p className="text-xs text-gray-500">
        Here&apos;s your starting setup. You can tweak any of these anytime later.
      </p>

      <div className="bg-gray-50 border border-gray-200 rounded-xl divide-y divide-gray-200/80">
        {rows.map((r) => (
          <div key={r.label} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-gray-600">{r.label}</span>
            <span className="text-gray-900 font-medium flex items-center gap-1 text-right">
              <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
              <span>{r.value}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex items-start gap-2.5 text-xs text-gray-700 leading-relaxed">
        <Settings size={15} className="shrink-0 mt-0.5 text-gray-600" />
        <div>
          <span className="font-semibold text-gray-900 block">Explore more inside Settings anytime</span>
          Open the Settings menu later to customize 3D VRM &amp; 2D PNGTuber avatars, Wake Word sensitivity, Webcam Vision, Local Memory, Proactive Mode, MCP Tools &amp; Skills, and Familia Network (P2P).
        </div>
      </div>
    </div>
  );
}
