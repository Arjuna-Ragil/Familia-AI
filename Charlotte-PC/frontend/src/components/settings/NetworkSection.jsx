import { useState } from 'react';
import { Radio, RefreshCw, Copy, Check, Server, Bot, AlertCircle, Wifi, WifiOff } from 'lucide-react';

export default function NetworkSection({
  networkStatus = {},
  onRefresh
}) {
  const [copied, setCopied] = useState(false);

  const {
    agentName = '',
    deviceName = '',
    tailscaleIp = '',
    serverUrl = '',
    serverOnline = false,
    wsConnected = false,
    agents = [],
    errorMessage = '',
    loading = false
  } = networkStatus;

  const handleCopyIp = () => {
    if (!tailscaleIp) return;
    navigator.clipboard.writeText(tailscaleIp);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isTailscaleActive = Boolean(tailscaleIp && tailscaleIp.startsWith('100.'));

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      {/* Header */}
      <div className="border-b border-gray-100 pb-2 space-y-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-gray-700">
            <Radio size={15} />
            <span>Familia Network & Mesh</span>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={() => onRefresh(true)}
              disabled={loading}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md text-xs text-gray-600 hover:text-black hover:bg-black/5 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              title="Refresh network and agent status"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          )}
        </div>
        {agentName && (
          <div className="text-[11px] text-gray-500 font-mono flex items-center gap-1.5 pl-6 truncate">
            <span className="font-semibold text-gray-700">{agentName}</span>
            <span className="text-gray-400">@</span>
            <span className="text-gray-500 truncate" title={deviceName}>
              {deviceName || 'desktop'}
            </span>
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-500" />
          <span className="break-all">{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Tailscale IP
            </span>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${isTailscaleActive
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isTailscaleActive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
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
                {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              </button>
            )}
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-white border border-gray-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1">
              <Server size={12} />
              <span>Network Server</span>
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${serverOnline
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                title="Server API Response"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${serverOnline ? 'bg-emerald-500' : 'bg-red-500'}`} />
                {serverOnline ? 'Online' : 'Offline'}
              </span>

              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${wsConnected
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-gray-100 text-gray-600 border border-gray-200'
                  }`}
                title="Real-time WebSocket Channel"
              >
                {wsConnected ? <Wifi size={10} className="text-emerald-600" /> : <WifiOff size={10} className="text-gray-400" />}
                {wsConnected ? 'Live WS' : 'WS Idle'}
              </span>
            </div>
          </div>
          <div className="text-xs text-gray-600 font-mono truncate mt-1" title={serverUrl}>
            {serverUrl || 'http://localhost:8081'}
          </div>
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
            <Bot size={13} />
            <span>Registered Network Agents</span>
          </span>
          <span className="text-[11px] text-gray-500 font-mono">
            {agents.length} agent{agents.length !== 1 ? 's' : ''}
          </span>
        </div>

        {agents.length === 0 ? (
          <div className="p-3 bg-gray-50/80 border border-dashed border-gray-200 rounded-lg text-center text-xs text-gray-500">
            {serverOnline
              ? 'No agents currently registered on the communication server.'
              : 'Communication server is offline. Start the server to see registered agents.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {agents.map((agent) => {
              const isOnline = agent.status?.toLowerCase() === 'online';
              const currentSelfName = (agentName || 'familia').toLowerCase();
              const isSelf = agent.name?.toLowerCase() === currentSelfName;

              return (
                <div
                  key={agent.id || agent.name}
                  className={`p-2 rounded-lg border text-xs transition-all ${isOnline
                      ? 'bg-white border-gray-200 shadow-sm'
                      : 'bg-gray-50/60 border-gray-200/80 opacity-75'
                    }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5 font-medium text-gray-800">
                      <span className="capitalize">{agent.name}</span>
                      {isSelf && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-black text-white font-medium">
                          You
                        </span>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${isOnline
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-gray-100 text-gray-500 border border-gray-200'
                        }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
                      {isOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-gray-500 font-mono mt-1 pt-1 border-t border-gray-100">
                    <span className="truncate max-w-27.5" title={agent.device || 'device'}>
                      {agent.device || 'unknown device'}
                    </span>
                    <span className="select-all">
                      {agent.ip || 'no ip'}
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
