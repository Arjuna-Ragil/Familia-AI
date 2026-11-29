import { useState } from 'react';
import { RefreshCw, Copy, Check, KeyRound, Link2, Trash2 } from 'lucide-react';

export default function NetworkSection({
  networkStatus = {},
  onRefresh,
  onGenerateInvite,
  onPairWithInvite,
  onRemovePeer
}) {
  const [copiedIp, setCopiedIp] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [inviteResult, setInviteResult] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [pairFeedback, setPairFeedback] = useState(null);

  const {
    agentName = '',
    deviceName = '',
    tailscaleIp = '',
    p2pPort = 47777,
    listening = false,
    listeningAddr = '',
    peers = [],
    errorMessage = '',
    loading = false
  } = networkStatus;

  const handleCopyIp = () => {
    if (!tailscaleIp) return;
    navigator.clipboard.writeText(tailscaleIp);
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 2000);
  };

  const handleGenerateInvite = async () => {
    if (!onGenerateInvite) return;
    setInviteLoading(true);
    setPairFeedback(null);
    try {
      const res = await onGenerateInvite();
      setInviteResult(res);
      setCopiedInvite(false);
    } catch (err) {
      setPairFeedback({ ok: false, text: err?.message || String(err) });
    } finally {
      setInviteLoading(false);
    }
  };

  const handleCopyInvite = () => {
    if (!inviteResult?.code) return;
    navigator.clipboard.writeText(inviteResult.code);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handlePair = async (e) => {
    e.preventDefault();
    const trimmed = inviteCodeInput.trim();
    if (!trimmed || !onPairWithInvite) return;
    setPairFeedback(null);
    try {
      await onPairWithInvite(trimmed);
      setInviteCodeInput('');
      setPairFeedback({ ok: true, text: 'Device paired successfully over Tailscale.' });
    } catch (err) {
      setPairFeedback({ ok: false, text: err?.message || String(err) });
    }
  };

  const handleRemovePeer = async (peerId) => {
    if (!onRemovePeer || !peerId) return;
    setPairFeedback(null);
    try {
      await onRemovePeer(peerId);
    } catch (err) {
      setPairFeedback({ ok: false, text: err?.message || String(err) });
    }
  };

  const isTailscaleActive = Boolean(tailscaleIp && tailscaleIp.startsWith('100.'));

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="border-b border-gray-100 pb-2 space-y-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-gray-700">
            <span>Familia P2P Network (Tailscale)</span>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={() => onRefresh(true)}
              disabled={loading}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md text-xs text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              title="Refresh Tailscale and peer status"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            </button>
          )}
        </div>
        {agentName && (
          <div className="text-[11px] text-gray-500 font-mono flex items-center gap-1.5 text-justify truncate">
            <span className="font-semibold text-gray-700">{agentName}</span>
            <span className="text-gray-400">@</span>
            <span className="text-gray-500 truncate" title={deviceName}>
              {deviceName || 'desktop'}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Tailscale IP
            </span>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${isTailscaleActive
                  ? 'bg-black text-white border border-gray-400'
                  : 'bg-gray-100 text-gray-500 border border-gray-200'
                }`}
            >
              {isTailscaleActive ? 'Connected' : 'Not Detected'}
            </span>
          </div>

          <div className="flex items-center justify-between mt-1">
            <span className="font-mono text-xs text-gray-800 font-medium select-all">
              {tailscaleIp || 'No Tailscale IPv4'}
            </span>
            {tailscaleIp && (
              <button
                type="button"
                onClick={handleCopyIp}
                className="p-1 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
                title="Copy IP"
              >
                {copiedIp ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              </button>
            )}
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Local P2P Node
            </span>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${listening
                  ? 'bg-black text-white border border-gray-400'
                  : 'bg-gray-100 text-gray-500 border border-gray-200'
                }`}
            >
              {listening ? 'Listening' : 'Inactive'}
            </span>
          </div>
          <div className="text-xs text-gray-600 font-mono truncate mt-1 text-left" title={listeningAddr || errorMessage}>
            {listeningAddr || (tailscaleIp ? `${tailscaleIp}:${p2pPort}` : `:${p2pPort} (Tailscale required)`)}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 text-left">
          {errorMessage}
        </div>
      )}

      <div className="p-2.5 rounded-lg bg-white border border-gray-200 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-gray-700">Pair Devices (1-Time Invite)</span>
          <button
            type="button"
            onClick={handleGenerateInvite}
            disabled={inviteLoading || !isTailscaleActive}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-black text-white hover:bg-gray-800 disabled:opacity-40 cursor-pointer transition-colors"
            title="Generate a 5-minute single-use invite code for another device"
          >
            <KeyRound size={12} />
            <span>{inviteLoading ? 'Generating...' : 'Generate Invite (5m)'}</span>
          </button>
        </div>

        {inviteResult?.code && (
          <div className="p-2 rounded-md bg-gray-50 border border-gray-200 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-gray-500 uppercase font-semibold">
                Single-Use Invite Code (valid 5 min)
              </span>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex items-center gap-1 text-[11px] text-gray-600 hover:text-black cursor-pointer"
              >
                {copiedInvite ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="font-mono text-[11px] text-gray-800 break-all select-all text-left">
              {inviteResult.code}
            </div>
          </div>
        )}

        <form onSubmit={handlePair} className="flex items-center gap-2 pt-0.5">
          <input
            type="text"
            value={inviteCodeInput}
            onChange={(e) => setInviteCodeInput(e.target.value)}
            placeholder="Paste familia-pair://... code from peer"
            className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-gray-50 border border-gray-200 rounded-md focus:outline-none focus:border-gray-400"
          />
          <button
            type="submit"
            disabled={loading || !inviteCodeInput.trim()}
            className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium bg-gray-900 text-white hover:bg-black disabled:opacity-40 cursor-pointer transition-colors"
          >
            <Link2 size={12} />
            <span>Pair</span>
          </button>
        </form>

        {pairFeedback && (
          <div
            className={`text-[11px] text-left px-2 py-1 rounded ${pairFeedback.ok
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-red-50 text-red-700 border border-red-200'
              }`}
          >
            {pairFeedback.text}
          </div>
        )}
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
            <span>Paired Peers</span>
          </span>
          <span className="text-[11px] text-gray-500 font-mono">
            {peers.length} peer{peers.length !== 1 ? 's' : ''}
          </span>
        </div>

        {peers.length === 0 ? (
          <div className="p-3 bg-gray-50/80 border border-dashed border-gray-200 rounded-lg text-center text-xs text-gray-500">
            No paired peers yet. Generate an invite on one device and paste it on the other over Tailscale.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {peers.map((peer) => {
              const isOnline = peer.status?.toLowerCase() === 'online';

              return (
                <div
                  key={peer.id}
                  className={`p-2 rounded-lg border text-xs transition-all ${isOnline
                      ? 'bg-white border-gray-200 shadow-sm'
                      : 'bg-gray-50/60 border-gray-200/80 opacity-80'
                    }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5 font-medium text-gray-800 truncate">
                      <span className="capitalize truncate">{peer.agentName}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${isOnline
                            ? 'bg-black text-white border border-gray-400'
                            : 'bg-gray-100 text-gray-500 border border-gray-200'
                          }`}
                        title={peer.error || (isOnline ? `${peer.latencyMs ?? 0}ms` : 'Offline')}
                      >
                        {isOnline ? `Online (${peer.latencyMs ?? 0}ms)` : 'Offline'}
                      </span>
                      {onRemovePeer && (
                        <button
                          type="button"
                          onClick={() => handleRemovePeer(peer.id)}
                          disabled={loading}
                          className="p-0.5 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40"
                          title={`Unpair ${peer.agentName}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-gray-500 font-mono mt-1 pt-1 border-t border-gray-100">
                    <span className="truncate max-w-28" title={peer.deviceName || 'device'}>
                      {peer.deviceName || 'unknown device'}
                    </span>
                    <span className="select-all">
                      {peer.tailscaleIp}:{peer.port}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
