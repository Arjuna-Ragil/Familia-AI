import { useState } from 'react';

export function useMcpAndToolsSettings({ config, setConfig }) {
  const [customTools, setCustomTools] = useState([]);
  const [showAddMcp, setShowAddMcp] = useState(false);
  const [newMcp, setNewMcp] = useState({
    key: '',
    mentionTag: '',
    keywords: '',
    command: 'npx',
    args: ''
  });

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

    const updatedMcp = {
      ...(config.mcpServers || {}),
      [cleanKey]: {
        name: cleanKey,
        mentionTag: tag,
        keywords: kwList,
        command: newMcp.command.trim(),
        args: argsList,
        enabled: true
      }
    };

    setConfig(prev => ({
      ...prev,
      mcpServers: updatedMcp
    }));

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        window.go.handlers.SettingsHandler.SaveConfig({
          ...config,
          mcpServers: updatedMcp
        });
      }
    } catch (e) {
      console.warn('[Settings] Failed to auto-save added MCP server:', e);
    }

    setNewMcp({ key: '', mentionTag: '', keywords: '', command: 'npx', args: '' });
    setShowAddMcp(false);
  };

  const handleToggleMcpServer = (key, enabled) => {
    const updatedMcp = {
      ...(config.mcpServers || {}),
      [key]: {
        ...config.mcpServers?.[key],
        enabled
      }
    };

    setConfig(prev => ({
      ...prev,
      mcpServers: updatedMcp
    }));

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        window.go.handlers.SettingsHandler.SaveConfig({
          ...config,
          mcpServers: updatedMcp
        });
      }
    } catch (e) {
      console.warn('[Settings] Failed to auto-save toggled MCP server:', e);
    }
  };

  const handleDeleteMcpServer = (key) => {
    const next = { ...(config.mcpServers || {}) };
    delete next[key];

    setConfig(prev => ({
      ...prev,
      mcpServers: next
    }));

    try {
      if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
        window.go.handlers.SettingsHandler.SaveConfig({
          ...config,
          mcpServers: next
        });
      }
    } catch (e) {
      console.warn('[Settings] Failed to auto-save deleted MCP server:', e);
    }
  };

  return {
    customTools,
    setCustomTools,
    showAddMcp,
    setShowAddMcp,
    newMcp,
    setNewMcp,
    loadCustomTools,
    handleToggleScript,
    handleOpenScriptsFolder,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleDeleteMcpServer
  };
}

