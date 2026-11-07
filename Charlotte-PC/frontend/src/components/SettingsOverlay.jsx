import { useState, useEffect } from 'react';
import { X, Sliders, User, Box, Server, Volume2, Plus, Trash2, Check, RefreshCw, AlertCircle, Terminal, FolderOpen } from 'lucide-react';

export default function SettingsOverlay({
  isOpen,
  onClose,
  toolbarPosition,
  setToolbarPosition,
  models,
  currentModelIndex,
  onSelectModel,
  onImportModel,
  onDeleteModel,
  onReloadModels,
  voiceVolume,
  setVoiceVolume,
  voicePitch,
  setVoicePitch,
  wakeWordSensitivity,
  setWakeWordSensitivity,
  wakeWord,
  setWakeWord,
  wakeWordEnabled,
  setWakeWordEnabled,
  isGhostMode,
  onConfigSaved
}) {
  const [config, setConfig] = useState({
    baseServerUrl: 'http://localhost:8081',
    searchServerUrl: 'http://localhost:8082',
    llmServerUrl: 'http://localhost:8080/v1/chat/completions',
    llmModel: 'gemma-4-E4B',
    persona: {
      characterName: 'Charlotte',
      userName: 'User',
      personality: 'Caring, smart, kinda shy, but still wants to open up. Slightly likes the user. Warm and conversational, not rigid.',
      appearance: 'Dark hair with pinkish color gradient flowing down, glasses with pink shaded lenses, and a pink bowtie in hair.',
      rolePurpose: 'Help and assist in day-to-day activities, studying, or general tasks.',
      additionalNotes: 'Always speak in English in the chat conversation, but for generated documents or files, write in whatever language requested.'
    },
    mcpServers: {}
  });

  const [customTools, setCustomTools] = useState([]);
  const [showAddMcp, setShowAddMcp] = useState(false);
  const [newMcp, setNewMcp] = useState({
    key: '',
    mentionTag: '',
    keywords: '',
    command: 'npx',
    args: ''
  });

  const [testStatus, setTestStatus] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadBackendConfig();
      loadCustomTools();
    }
  }, [isOpen]);

  const loadBackendConfig = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.GetConfig) {
        const backendCfg = await window.go.handlers.SettingsHandler.GetConfig();
        if (backendCfg) {
          setConfig(prev => ({
            ...prev,
            ...backendCfg,
            persona: {
              ...prev.persona,
              ...(backendCfg.persona || {})
            },
            mcpServers: backendCfg.mcpServers || {}
          }));
        }
      }
    } catch (err) {
      console.warn('[Settings] Failed to fetch backend config, using defaults:', err);
    }
  };

  const loadCustomTools = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.GetCustomTools) {
        const list = await window.go.handlers.SettingsHandler.GetCustomTools();
        setCustomTools(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      console.warn('[Settings] Failed to load custom tools:', err);
    }
  };

  const handleToggleScript = async (folderName, enabled) => {
    try {
      if (window.go?.handlers?.SettingsHandler?.ToggleCustomTool) {
        const updated = await window.go.handlers.SettingsHandler.ToggleCustomTool(folderName, enabled);
        if (Array.isArray(updated)) {
          setCustomTools(updated);
        }
      }
    } catch (err) {
      console.error('[Settings] Failed to toggle script tool:', err);
    }
  };

  const handleOpenScriptsFolder = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.OpenScriptsFolder) {
        await window.go.handlers.SettingsHandler.OpenScriptsFolder();
      }
    } catch (err) {
      console.error('[Settings] Failed to open scripts folder:', err);
    }
  };

  const handleAddMcpServer = () => {
    const cleanKey = newMcp.key.trim().toLowerCase().replace(/\s+/g, '_');
    if (!cleanKey || !newMcp.command.trim()) return;

    const tag = newMcp.mentionTag.trim()
      ? (newMcp.mentionTag.trim().startsWith('@') ? newMcp.mentionTag.trim() : '@' + newMcp.mentionTag.trim())
      : '@' + cleanKey;

    const kwList = newMcp.keywords
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const argsList = newMcp.args
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    setConfig(prev => ({
      ...prev,
      mcpServers: {
        ...(prev.mcpServers || {}),
        [cleanKey]: {
          name: cleanKey,
          mentionTag: tag,
          keywords: kwList,
          command: newMcp.command.trim(),
          args: argsList,
          enabled: true
        }
      }
    }));

    setNewMcp({ key: '', mentionTag: '', keywords: '', command: 'npx', args: '' });
    setShowAddMcp(false);
  };

  const handleToggleMcpServer = (key, enabled) => {
    setConfig(prev => ({
      ...prev,
      mcpServers: {
        ...(prev.mcpServers || {}),
        [key]: {
          ...prev.mcpServers[key],
          enabled
        }
      }
    }));
  };

  const handleDeleteMcpServer = (key) => {
    setConfig(prev => {
      const next = { ...(prev.mcpServers || {}) };
      delete next[key];
      return {
        ...prev,
        mcpServers: next
      };
    });
  };

  const handlePersonaChange = (field, value) => {
    setConfig(prev => ({
      ...prev,
      persona: {
        ...prev.persona,
        [field]: value
      }
    }));
  };

  const handleSystemChange = (field, value) => {
    setConfig(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleTestConnection = async (type, url) => {
    setTestStatus(prev => ({ ...prev, [type]: { loading: true } }));
    try {
      if (window.go?.handlers?.SettingsHandler?.TestConnection) {
        const [ok, msg] = await window.go.handlers.SettingsHandler.TestConnection(url);
        setTestStatus(prev => ({ ...prev, [type]: { loading: false, ok, msg } }));
      } else {
        setTestStatus(prev => ({ ...prev, [type]: { loading: false, ok: true, msg: 'Ready' } }));
      }
    } catch (e) {
      setTestStatus(prev => ({ ...prev, [type]: { loading: false, ok: false, msg: e.message || String(e) } }));
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      // 1. Simpan ke backend Go (config.json)
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        await window.go.handlers.SettingsHandler.SaveConfig(config);
      }
      // 2. Simpan UI preferences ke localStorage
      localStorage.setItem('charlotte_toolbar_pos', toolbarPosition);
      localStorage.setItem('charlotte_voice_vol', voiceVolume);
      localStorage.setItem('charlotte_voice_pitch', voicePitch);
      localStorage.setItem('charlotte_wakeword_sens', wakeWordSensitivity);
      localStorage.setItem('charlotte_wakeword', wakeWord || '');
      localStorage.setItem('charlotte_wakeword_enabled', wakeWordEnabled ? 'true' : 'false');

      if (onConfigSaved) {
        onConfigSaved(config);
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('[Settings] Failed to save config:', err);
      alert('Gagal menyimpan konfigurasi: ' + (err.message || err));
    } finally {
      setIsSaving(false);
    }
  };

  const triggerImport = async () => {
    if (isImporting) return;
    setIsImporting(true);
    try {
      if (onImportModel) {
        await onImportModel();
      }
    } finally {
      setIsImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 z-40 bg-black/30 backdrop-blur-sm flex items-center justify-center p-3 pointer-events-auto">
      <div className="w-full max-w-xl max-h-[92vh] bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-white/60 flex flex-col overflow-hidden text-gray-800 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-gray-200/80 flex items-center justify-between bg-white/60">
          <div className="flex items-center gap-2">
            <Sliders size={18} className="text-gray-700" />
            <h2 className="font-bold text-base text-gray-800">Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-black/5 transition-colors cursor-pointer"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body with Clean Separated Card Containers */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">

          {/* Section 1: General Preferences */}
          <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
              <Sliders size={15} />
              <span>General</span>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium text-gray-800">Toolbar Position</div>
                <div className="text-xs text-gray-500">Side location for the floating navigation buttons</div>
              </div>
              <div className="flex bg-gray-100 p-0.5 rounded-lg border border-gray-200">
                <button
                  type="button"
                  onClick={() => setToolbarPosition('left')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                    toolbarPosition === 'left' ? 'bg-white shadow-sm text-gray-800 font-semibold' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Left
                </button>
                <button
                  type="button"
                  onClick={() => setToolbarPosition('right')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                    toolbarPosition === 'right' ? 'bg-white shadow-sm text-gray-800 font-semibold' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Right
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div>
                <div className="font-medium text-gray-800">Ghost Mode (Click-Through)</div>
                <div className="text-xs text-gray-500">Shortcut: Win + Alt + H</div>
              </div>
              <div className="text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200">
                {isGhostMode ? 'Active' : 'Inactive'}
              </div>
            </div>
          </div>

          {/* Section 2: Character Persona */}
          <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
              <User size={15} />
              <span>Character & Persona</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Character Name</label>
                <input
                  type="text"
                  value={config.persona.characterName}
                  onChange={(e) => handlePersonaChange('characterName', e.target.value)}
                  placeholder="e.g. Charlotte"
                  className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">User Name</label>
                <input
                  type="text"
                  value={config.persona.userName}
                  onChange={(e) => handlePersonaChange('userName', e.target.value)}
                  placeholder="e.g. Juna"
                  className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Personality</label>
              <textarea
                rows={2}
                value={config.persona.personality}
                onChange={(e) => handlePersonaChange('personality', e.target.value)}
                placeholder="Describe character attitude, vibe, and mannerisms..."
                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Visual Appearance</label>
              <textarea
                rows={2}
                value={config.persona.appearance}
                onChange={(e) => handlePersonaChange('appearance', e.target.value)}
                placeholder="Hair color, clothes, glasses, and visual features..."
                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Role & Working Relationship</label>
              <input
                type="text"
                value={config.persona.rolePurpose}
                onChange={(e) => handlePersonaChange('rolePurpose', e.target.value)}
                placeholder="e.g. Coding assistant, study companion, day-to-day partner"
                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Additional Guidelines</label>
              <textarea
                rows={2}
                value={config.persona.additionalNotes}
                onChange={(e) => handlePersonaChange('additionalNotes', e.target.value)}
                placeholder="Any specific instructions, language preferences, or quirks..."
                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
              />
            </div>
          </div>

          {/* Section 3: 3D Models */}
          <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <div className="flex items-center gap-2 font-semibold text-gray-700">
                <Box size={15} />
                <span>3D Models</span>
              </div>
              <div className="flex items-center gap-1.5">
                {onReloadModels && (
                  <button
                    type="button"
                    onClick={onReloadModels}
                    className="p-1 rounded-md text-gray-500 hover:text-black hover:bg-black/5 active:rotate-180 transition-all cursor-pointer"
                    title="Reload models list"
                  >
                    <RefreshCw size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={triggerImport}
                  disabled={isImporting}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-black text-white text-xs font-medium hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Plus size={13} />
                  <span>Import VRM</span>
                </button>
              </div>
            </div>

            <div className="text-xs text-gray-500">
              Models are loaded from the local <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-700">models/</code> directory.
            </div>

            {models.length === 0 ? (
              <div className="p-3 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-xs text-gray-500">
                No custom models in folder. Using built-in default model.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {models.map((model, idx) => (
                  <div
                    key={model.name + idx}
                    onClick={() => onSelectModel(idx)}
                    className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                      currentModelIndex === idx
                        ? 'border-black bg-neutral-50 font-semibold text-black shadow-sm'
                        : 'border-gray-200 hover:border-gray-300 bg-white text-gray-700'
                    }`}
                  >
                    <span className="truncate pr-2" title={model.name}>{model.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {currentModelIndex === idx && <Check size={13} className="text-black" />}
                      {!model.isDefault && onDeleteModel && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteModel(model.fileName || model.name + '.vrm');
                          }}
                          className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors"
                          title="Delete model"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 4: System Endpoints */}
          <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
              <Server size={15} />
              <span>System Endpoints</span>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-medium text-gray-600">Base Server URL (Familia / Memory / Word)</label>
                <button
                  type="button"
                  onClick={() => handleTestConnection('base', config.baseServerUrl + '/api/ping')}
                  className="text-[11px] text-gray-600 hover:text-black underline cursor-pointer"
                >
                  Test
                </button>
              </div>
              <input
                type="text"
                value={config.baseServerUrl}
                onChange={(e) => handleSystemChange('baseServerUrl', e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
              />
              {testStatus.base && (
                <div className={`mt-1 text-[11px] flex items-center gap-1 ${testStatus.base.ok ? 'text-green-600' : 'text-red-500'}`}>
                  {testStatus.base.loading ? <RefreshCw size={11} className="animate-spin" /> : testStatus.base.ok ? <Check size={11} /> : <AlertCircle size={11} />}
                  <span>{testStatus.base.msg || 'Checking...'}</span>
                </div>
              )}
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-medium text-gray-600">LLM Server URL</label>
                <button
                  type="button"
                  onClick={() => handleTestConnection('llm', config.llmServerUrl.replace(/\/chat\/completions.*/, ''))}
                  className="text-[11px] text-gray-600 hover:text-black underline cursor-pointer"
                >
                  Test
                </button>
              </div>
              <input
                type="text"
                value={config.llmServerUrl}
                onChange={(e) => handleSystemChange('llmServerUrl', e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">LLM Model Name</label>
                <input
                  type="text"
                  value={config.llmModel}
                  onChange={(e) => handleSystemChange('llmModel', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Search Server URL</label>
                <input
                  type="text"
                  value={config.searchServerUrl}
                  onChange={(e) => handleSystemChange('searchServerUrl', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 5: Voice & Speech */}
          <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
              <Volume2 size={15} />
              <span>Voice & Audio</span>
            </div>

            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="font-medium text-gray-700">TTS Audio Volume</span>
                <span className="text-gray-500 font-mono">{Math.round(voiceVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={voiceVolume}
                onChange={(e) => setVoiceVolume(parseFloat(e.target.value))}
                className="w-full accent-black cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="font-medium text-gray-700">Voice Pitch / Detune</span>
                <span className="text-gray-500 font-mono">{voicePitch}</span>
              </div>
              <input
                type="range"
                min="-600"
                max="600"
                step="25"
                value={voicePitch}
                onChange={(e) => setVoicePitch(parseInt(e.target.value, 10))}
                className="w-full accent-black cursor-pointer"
              />
            </div>

            {/* Wake Word Preferences */}
            <div className="pt-2 border-t border-gray-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-xs font-medium text-gray-700">Wake Word Listening</label>
                  <p className="text-[11px] text-gray-500">Automatically start listening when call word is spoken.</p>
                </div>
                <input
                  type="checkbox"
                  checked={wakeWordEnabled}
                  onChange={(e) => setWakeWordEnabled(e.target.checked)}
                  className="w-4 h-4 accent-black rounded cursor-pointer"
                />
              </div>

              {wakeWordEnabled && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Call Name / Wake Word
                    </label>
                    <input
                      type="text"
                      value={wakeWord}
                      onChange={(e) => setWakeWord(e.target.value)}
                      placeholder={config.persona.characterName ? config.persona.characterName.toLowerCase().split(' ')[0] : 'charlotte'}
                      className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 font-mono focus:outline-none focus:ring-1 focus:ring-black"
                    />
                    <div className="mt-1 text-[11px] text-gray-500">
                      Leave empty to automatically use character name: <span className="font-mono text-gray-700 font-medium">{config.persona.characterName ? config.persona.characterName.toLowerCase().split(' ')[0] : 'charlotte'}</span>
                    </div>
                  </div>

                  {/* Vocabulary Disclaimer Box */}
                  <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs space-y-1.5 text-gray-600">
                    <div className="font-semibold text-gray-800 text-[11px] tracking-wide uppercase">
                      Wake Word Offline Vocabulary Notice
                    </div>
                    <p className="leading-relaxed text-[11px]">
                      The local speech engine (Vosk) uses an offline English vocabulary. Standard English words or common names work best.
                    </p>
                    <p className="leading-relaxed text-[11px] text-gray-500">
                      If your character uses a unique, fantasy, or non-English name (e.g. anime names), Vosk might not recognize it. In that case, you can set a custom English call name below.
                    </p>
                    <div className="pt-1 flex flex-wrap gap-1.5 items-center text-[11px]">
                      <span className="font-medium text-gray-700">Quick suggestions:</span>
                      {['assistant', 'computer'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setWakeWord(preset)}
                          className="px-2 py-0.5 bg-white border border-gray-200 hover:border-black rounded text-[11px] font-mono text-gray-700 hover:text-black transition-colors cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center text-xs mb-1">
                      <span className="font-medium text-gray-700">Wake Word Sensitivity</span>
                      <span className="text-gray-500 font-mono">{Math.round(wakeWordSensitivity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="0.95"
                      step="0.05"
                      value={wakeWordSensitivity}
                      onChange={(e) => setWakeWordSensitivity(parseFloat(e.target.value))}
                      className="w-full accent-black cursor-pointer"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Section 6: Dynamic Tools & MCP Extensions */}
          <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <div className="flex items-center gap-2 font-semibold text-gray-700">
                <Terminal size={15} />
                <span>Dynamic Tools & MCP</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={loadCustomTools}
                  className="p-1 rounded-md text-gray-500 hover:text-black hover:bg-black/5 active:rotate-180 transition-all cursor-pointer"
                  title="Reload scripts"
                >
                  <RefreshCw size={13} />
                </button>
                <button
                  type="button"
                  onClick={handleOpenScriptsFolder}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-gray-300 text-gray-700 text-xs font-medium hover:bg-gray-100 active:scale-95 transition-all cursor-pointer"
                >
                  <FolderOpen size={13} />
                  <span>Open Scripts Folder</span>
                </button>
              </div>
            </div>

            <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-[11px] text-gray-600 leading-relaxed">
              <span className="font-semibold text-gray-800">On-Demand Activation: </span>
              To keep context window light, custom scripts and MCP servers are only loaded into the prompt when explicitly mentioned (e.g. <code className="bg-white border border-gray-200 px-1 rounded font-mono text-gray-800">@pcinfo</code>) or when their trigger keywords are spoken via microphone.
            </div>

            {/* Part A: Local Polyglot Scripts */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-gray-700">
                Local Scripts (<code className="font-mono text-[11px] text-gray-600">scripts/</code>)
              </div>

              {customTools.length === 0 ? (
                <div className="p-3 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-xs text-gray-500">
                  No custom scripts found in <code className="font-mono">scripts/</code> directory.
                </div>
              ) : (
                <div className="space-y-2">
                  {customTools.map((tool) => (
                    <div
                      key={tool.folderName}
                      className={`p-2.5 rounded-lg border transition-all flex items-start justify-between gap-3 ${
                        tool.enabled ? 'bg-white border-gray-200' : 'bg-gray-50/70 border-gray-200 opacity-60'
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs text-gray-800">{tool.name}</span>
                          <span className="px-1.5 py-0.5 bg-black text-white rounded text-[10px] font-mono">
                            {tool.mentionTag}
                          </span>
                          <span className="px-1.5 py-0.5 bg-gray-100 border border-gray-200 text-gray-700 rounded text-[10px] font-medium">
                            {tool.language}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-600 leading-snug">{tool.description}</p>
                        {tool.keywords && tool.keywords.length > 0 && (
                          <div className="text-[10px] text-gray-500">
                            <span className="font-medium">Voice keywords: </span>
                            <span className="font-mono">{tool.keywords.join(', ')}</span>
                          </div>
                        )}
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(tool.enabled)}
                        onChange={(e) => handleToggleScript(tool.folderName, e.target.checked)}
                        className="mt-1 w-4 h-4 accent-black rounded cursor-pointer shrink-0"
                        title={tool.enabled ? "Disable script" : "Enable script"}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Part B: MCP Servers */}
            <div className="pt-2 border-t border-gray-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-700">MCP Servers (Stdio)</span>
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
                      onClick={handleAddMcpServer}
                      className="px-2.5 py-1 rounded bg-black text-white text-[11px] font-medium hover:bg-neutral-800 cursor-pointer"
                    >
                      Add Server
                    </button>
                  </div>
                </div>
              )}

              {Object.keys(config.mcpServers || {}).length === 0 ? (
                <div className="p-2.5 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-[11px] text-gray-500">
                  No MCP servers configured. Click "Add MCP" to register an external stdio MCP server.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {Object.entries(config.mcpServers || {}).map(([key, srv]) => (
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
                          onChange={(e) => handleToggleMcpServer(key, e.target.checked)}
                          className="w-4 h-4 accent-black rounded cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteMcpServer(key)}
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

        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-gray-200/80 bg-white/60 flex items-center justify-between">
          <div>
            {saveSuccess && (
              <span className="text-xs font-semibold text-green-600 flex items-center gap-1">
                <Check size={13} />
                <span>Saved successfully</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-4 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
            >
              {isSaving && <RefreshCw size={12} className="animate-spin" />}
              <span>Save Changes</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

