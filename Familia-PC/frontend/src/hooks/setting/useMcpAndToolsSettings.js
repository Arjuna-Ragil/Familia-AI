import { useState } from 'react';

export function useMcpAndToolsSettings({ config, setConfig }) {
  const [skills, setSkills] = useState([]);
  const [showAddMcp, setShowAddMcp] = useState(false);
  const [newMcp, setNewMcp] = useState({
    key: '',
    mentionTag: '',
    keywords: '',
    command: 'npx',
    args: ''
  });

  const loadSkills = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.GetSkills) {
        const list = await window.go.handlers.SettingsHandler.GetSkills();
        setSkills(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      console.warn('[Settings] Failed to load skills:', err);
    }
  };

  const handleToggleSkill = async (origin, folderName, enabled) => {
    try {
      if (window.go?.handlers?.SettingsHandler?.ToggleSkill) {
        const updated = await window.go.handlers.SettingsHandler.ToggleSkill(origin, folderName, enabled);
        if (Array.isArray(updated)) {
          setSkills(updated);
        }
      }
    } catch (err) {
      console.error('[Settings] Failed to toggle skill:', err);
    }
  };

  const handleOpenSkillsFolder = async () => {
    try {
      if (window.go?.handlers?.SettingsHandler?.OpenSkillsFolder) {
        await window.go.handlers.SettingsHandler.OpenSkillsFolder();
      }
    } catch (err) {
      console.error('[Settings] Failed to open skills folder:', err);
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
    skills,
    setSkills,
    showAddMcp,
    setShowAddMcp,
    newMcp,
    setNewMcp,
    loadSkills,
    handleToggleSkill,
    handleOpenSkillsFolder,
    handleAddMcpServer,
    handleToggleMcpServer,
    handleDeleteMcpServer
  };
}

