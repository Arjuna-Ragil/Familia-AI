import { RefreshCw, FolderOpen, Plus, Trash2 } from 'lucide-react';

export default function DynamicToolsSection({
  skills = [],
  onReloadSkills,
  onOpenSkillsFolder,
  onToggleSkill,
  mcpServers = {},
  showAddMcp,
  setShowAddMcp,
  newMcp,
  setNewMcp,
  onAddMcpServer,
  onToggleMcpServer,
  onDeleteMcpServer
}) {
  const internalSkills = skills.filter((s) => s.origin === 'internal');
  const externalSkills = skills.filter((s) => s.origin !== 'internal');

  const renderSkillCard = (skill) => {
    const hasConflict = Boolean(skill.conflictError);
    const toolItems = [
      ...(Array.isArray(skill.compiledTools) ? skill.compiledTools : []),
      ...(Array.isArray(skill.scriptFiles) ? skill.scriptFiles : [])
    ];
    return (
      <div
        key={`${skill.origin || 'external'}-${skill.folderName}`}
        className={`p-2.5 rounded-lg border transition-all flex items-start justify-between gap-3 ${
          hasConflict
            ? 'bg-red-50/70 border-red-300'
            : skill.enabled
              ? 'bg-white border-gray-200'
              : 'bg-gray-50/70 border-gray-200 opacity-60'
        }`}
      >
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-xs text-gray-800">{skill.name}</span>
            <span
              className={`px-1.5 py-0.5 border rounded text-[10px] font-medium ${
                hasConflict
                  ? 'bg-red-100 border-red-300 text-red-700'
                  : 'bg-gray-100 border-gray-200 text-gray-700'
              }`}
            >
              {skill.kind || (skill.origin === 'internal' ? 'built-in' : 'custom')}
            </span>
          </div>
          {hasConflict && (
            <p className="text-[11px] text-red-700 font-medium leading-snug">{skill.conflictError}</p>
          )}
          {skill.description && (
            <p className="text-[11px] text-gray-600 leading-snug">{skill.description}</p>
          )}
          {toolItems.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {toolItems.map((item) => (
                <span
                  key={item}
                  className="px-1.5 py-0.5 bg-gray-100 border border-gray-200 rounded text-[10px] font-mono text-gray-700"
                >
                  {item}
                </span>
              ))}
            </div>
          )}
        </div>
        <input
          type="checkbox"
          disabled={hasConflict}
          checked={!hasConflict && Boolean(skill.enabled)}
          onChange={(e) => onToggleSkill && onToggleSkill(skill.origin || 'external', skill.folderName, e.target.checked)}
          className="mt-1 w-4 h-4 accent-black rounded cursor-pointer shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
          title={hasConflict ? skill.conflictError : skill.enabled ? 'Disable skill' : 'Enable skill'}
        />
      </div>
    );
  };

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
          <span>Skills & MCP Tools</span>
        </div>
        <div className="flex items-center gap-1.5">
          {onOpenSkillsFolder && (
            <button
              type="button"
              onClick={onOpenSkillsFolder}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-gray-300 text-gray-700 text-xs font-medium hover:bg-gray-100 active:scale-95 transition-all cursor-pointer"
            >
              <FolderOpen size={13} />
              <span>Open Skills</span>
            </button>
          )}
          {onReloadSkills && (
            <button
              type="button"
              onClick={onReloadSkills}
              className="p-1 rounded-md text-gray-500 hover:text-black hover:bg-black/5 active:rotate-180 transition-all cursor-pointer"
              title="Reload skills"
            >
              <RefreshCw size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-gray-700 text-left">
          Internal Skills (Built-in)
        </div>
        {internalSkills.length === 0 ? (
          <div className="p-3 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-xs text-gray-500">
            No built-in skills loaded.
          </div>
        ) : (
          <div className="space-y-2 text-justify">
            {internalSkills.map(renderSkillCard)}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-gray-100 space-y-2">
        <div className="text-xs font-semibold text-gray-700 text-left">
          External Skills (Custom)
        </div>
        {externalSkills.length === 0 ? (
          <div className="p-3 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-xs text-gray-500">
            No custom skills installed in <code className="font-mono">ext_skills/</code> directory. Click <strong>Open Skills</strong> to add one.
          </div>
        ) : (
          <div className="space-y-2 text-justify">
            {externalSkills.map(renderSkillCard)}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-gray-100 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-700">MCP Servers</span>
          <button
            type="button"
            onClick={() => setShowAddMcp(!showAddMcp)}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-black text-white text-[11px] font-medium hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <Plus size={12} />
            <span>Add MCP</span>
          </button>
        </div>

        {showAddMcp && (
          <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-lg space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-gray-600 mb-0.5">Server ID</label>
                <input
                  type="text"
                  placeholder="e.g. spotify"
                  value={newMcp.key}
                  onChange={(e) => setNewMcp(prev => ({ ...prev, key: e.target.value }))}
                  className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs font-mono focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-gray-600 mb-0.5">Mention Tag</label>
                <input
                  type="text"
                  placeholder="e.g. @spotify"
                  value={newMcp.mentionTag}
                  onChange={(e) => setNewMcp(prev => ({ ...prev, mentionTag: e.target.value }))}
                  className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs font-mono focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-0.5">Voice Keywords (comma separated)</label>
              <input
                type="text"
                placeholder="e.g. spotify, music, play song"
                value={newMcp.keywords}
                onChange={(e) => setNewMcp(prev => ({ ...prev, keywords: e.target.value }))}
                className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-black"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-gray-600 mb-0.5">Command</label>
                <input
                  type="text"
                  placeholder="npx"
                  value={newMcp.command}
                  onChange={(e) => setNewMcp(prev => ({ ...prev, command: e.target.value }))}
                  className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs font-mono focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-medium text-gray-600 mb-0.5">Arguments</label>
                <input
                  type="text"
                  placeholder="-y @modelcontextprotocol/server-..."
                  value={newMcp.args}
                  onChange={(e) => setNewMcp(prev => ({ ...prev, args: e.target.value }))}
                  className="w-full px-2 py-1 bg-white border border-gray-300 rounded text-xs font-mono focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
            </div>
            <div className="flex justify-end gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setShowAddMcp(false)}
                className="px-2.5 py-1 rounded border border-gray-300 text-gray-600 text-[11px] hover:bg-gray-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onAddMcpServer}
                className="px-2.5 py-1 rounded bg-black text-white text-[11px] font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Add Server
              </button>
            </div>
          </div>
        )}

        {Object.keys(mcpServers || {}).length === 0 ? (
          <div className="p-2.5 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-[11px] text-gray-500">
            No MCP servers configured. Click "Add MCP" to register an external stdio MCP server.
          </div>
        ) : (
          <div className="space-y-1.5 text-justify">
            {Object.entries(mcpServers || {}).map(([key, srv]) => (
              <div
                key={key}
                className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                  srv.enabled ? 'bg-white border-gray-200' : 'bg-gray-50 border-gray-200 opacity-60'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-xs text-gray-800">{key}</span>
                    <span className="px-1.5 py-0.5 bg-black text-white rounded text-[10px] font-mono">
                      {srv.mentionTag || '@' + key}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-500 font-mono truncate">
                    {srv.command} {(srv.args || []).join(' ')}
                  </div>
                  {srv.keywords && srv.keywords.length > 0 && (
                    <div className="text-[10px] text-gray-500">
                      Keywords: <span className="font-mono">{srv.keywords.join(', ')}</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={Boolean(srv.enabled)}
                    onChange={(e) => onToggleMcpServer && onToggleMcpServer(key, e.target.checked)}
                    className="w-4 h-4 accent-black rounded cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteMcpServer && onDeleteMcpServer(key)}
                    className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors cursor-pointer"
                    title="Remove MCP server"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
