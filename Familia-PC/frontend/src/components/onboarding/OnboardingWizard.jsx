import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, Check, X } from 'lucide-react';
import { getDefaultConfig } from '../../hooks/setting/configDefaults';
import { useLlamaRunnerSettings } from '../../hooks/setting/useLlamaRunnerSettings';
import { useSttRunnerSettings } from '../../hooks/setting/useSttRunnerSettings';
import { useTtsRunnerSettings } from '../../hooks/setting/useTtsRunnerSettings';
import { PERSONA_STEP_PRESETS } from './onboardingPresets';
import IdentityStep from './IdentityStep';
import PersonaStep from './PersonaStep';
import LlmSetupStep from './LlmSetupStep';
import VoiceSetupStep from './VoiceSetupStep';
import WebAccessStep from './WebAccessStep';
import CompletionStep from './CompletionStep';

const TOTAL_STEPS = 10;

export default function OnboardingWizard({ isOpen, onClose, onConfigSaved }) {
  const [step, setStep] = useState(1);
  const [config, setConfig] = useState(getDefaultConfig);
  const [saving, setSaving] = useState(false);

  const [llmVerifyState, setLlmVerifyState] = useState(null);
  const [webTestState, setWebTestState] = useState(null);

  const [sttSkipped, setSttSkipped] = useState(false);
  const [ttsSkipped, setTtsSkipped] = useState(false);
  const [webSkipped, setWebSkipped] = useState(false);

  const [sttCloudDraft, setSttCloudDraft] = useState({
    provider: 'openai_compatible',
    endpoint: 'https://api.groq.com/openai/v1/audio/transcriptions',
    apiKey: '',
    model: 'whisper-large-v3-turbo'
  });
  const [sttCloudSaved, setSttCloudSaved] = useState(false);

  const [ttsCloudDraft, setTtsCloudDraft] = useState({
    provider: 'openai_compatible',
    endpoint: 'https://api.openai.com/v1/audio/speech',
    apiKey: '',
    model: 'tts-1',
    voice: 'nova'
  });
  const [ttsCloudSaved, setTtsCloudSaved] = useState(false);

  const patchConfigField = useCallback(async (patch) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    if (window.go?.handlers?.SettingsHandler?.PatchConfig) {
      try {
        const merged = await window.go.handlers.SettingsHandler.PatchConfig(patch);
        if (merged) {
          setConfig((prev) => ({ ...prev, ...merged }));
        }
      } catch (err) {
        console.warn('[Onboarding] PatchConfig failed:', err);
      }
    }
  }, []);

  const llamaRunner = useLlamaRunnerSettings({
    isOpen,
    onServerRunning: ({ serverUrl, model } = {}) => {
      setConfig((prev) => {
        if (prev.llmProviderMode === 'cloud') return prev;
        return {
          ...prev,
          llmServerUrl:
            serverUrl && !String(serverUrl).includes('[object')
              ? serverUrl
              : `http://localhost:${prev.llamaPort || 8080}/v1/chat/completions`,
          llmModel: model || prev.llmModel
        };
      });
    },
    onModelChange: (modelAlias) => {
      setConfig((prev) => ({ ...prev, llmModel: modelAlias }));
    },
    onPathSync: (llamaPath) => {
      setConfig((prev) => ({ ...prev, llamaPath }));
    }
  });

  const sttRunner = useSttRunnerSettings({
    isOpen,
    onModePersist: (modeOrPatch) =>
      patchConfigField(
        typeof modeOrPatch === 'string'
          ? { sttProviderMode: modeOrPatch }
          : modeOrPatch || {}
      ),
    onPathSync: (whisperPath) => setConfig((prev) => ({ ...prev, whisperPath }))
  });

  const ttsRunner = useTtsRunnerSettings({
    isOpen,
    config,
    onModePersist: (modeOrPatch) =>
      patchConfigField(
        typeof modeOrPatch === 'string'
          ? { ttsProviderMode: modeOrPatch }
          : modeOrPatch || {}
      ),
    onPathSync: (piperPath) => setConfig((prev) => ({ ...prev, piperPath }))
  });

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setLlmVerifyState(null);
    setWebTestState(null);
    setSttSkipped(false);
    setTtsSkipped(false);
    setWebSkipped(false);

    const loadCfg = async () => {
      try {
        if (window.go?.handlers?.SettingsHandler?.GetConfig) {
          const loaded = await window.go.handlers.SettingsHandler.GetConfig();
          let cloudList = [];
          try {
            if (window.go?.handlers?.SettingsHandler?.GetCloudModels) {
              const loadedCloud = await window.go.handlers.SettingsHandler.GetCloudModels();
              if (Array.isArray(loadedCloud) && loadedCloud.length > 0) {
                cloudList = loadedCloud;
              }
            }
          } catch {}

          if (loaded) {
            const def = getDefaultConfig();
            const safeCloudModels =
              cloudList.length > 0
                ? cloudList
                : Array.isArray(loaded.cloudModels)
                  ? loaded.cloudModels
                  : [];
            const rawLlmUrl = loaded.llmServerUrl || def.llmServerUrl;
            const cleanLlmUrl = String(rawLlmUrl).includes('[object')
              ? 'http://localhost:8080/v1/chat/completions'
              : rawLlmUrl;

            const merged = {
              ...def,
              ...loaded,
              cloudModels: safeCloudModels,
              llmServerUrl: cleanLlmUrl,
              persona: { ...def.persona, ...(loaded.persona || {}) }
            };
            setConfig(merged);
            setSttCloudDraft({
              provider: merged.sttCloudProvider || 'openai_compatible',
              endpoint: merged.sttCloudEndpoint || 'https://api.groq.com/openai/v1/audio/transcriptions',
              apiKey: merged.sttCloudApiKey || '',
              model: merged.sttCloudModel || 'whisper-large-v3-turbo'
            });
            setTtsCloudDraft({
              provider: merged.ttsCloudProvider || 'openai_compatible',
              endpoint: merged.ttsCloudEndpoint || 'https://api.openai.com/v1/audio/speech',
              apiKey: merged.ttsCloudApiKey || '',
              model: merged.ttsCloudModel || 'tts-1',
              voice: merged.ttsCloudVoice || 'nova'
            });

            if (merged.llamaPath) {
              llamaRunner.verifyAndLoadLlamaFolder(merged.llamaPath);
            }
            if (merged.whisperPath) {
              sttRunner.verifyAndLoadWhisperFolder(merged.whisperPath);
            }
            if (merged.piperPath) {
              ttsRunner.verifyAndLoadPiperFolder(merged.piperPath, false);
            }
          }
        }
      } catch (e) {
        console.warn('[Onboarding] Failed loading config:', e);
      }
    };
    loadCfg();
  }, [isOpen]);

  // Reset verification badge whenever user switches mode or endpoint/model
  useEffect(() => {
    setLlmVerifyState(null);
  }, [config.llmProviderMode, config.activeCloudModelId, config.llmServerUrl]);

  if (!isOpen) return null;

  const updatePersonaField = (field, val) => {
    setConfig((prev) => ({
      ...prev,
      persona: {
        ...(prev.persona || {}),
        [field]: val
      }
    }));
  };

  const handleLlmModeChange = async (mode) => {
    localStorage.setItem('familia_llm_mode', mode);
    await patchConfigField({ llmProviderMode: mode });
  };

  const handleSelectCloudModel = async (id) => {
    const selected = (config.cloudModels || []).find((m) => m.id === id);
    const patch = {
      activeCloudModelId: id,
      llmProviderMode: 'cloud',
      ...(selected
        ? {
            llmServerUrl: selected.endpointUrl,
            llmApiKey: selected.apiKey,
            llmModel: selected.model
          }
        : {})
    };
    localStorage.setItem('familia_llm_mode', 'cloud');
    await patchConfigField(patch);
  };

  const handleAddCloudModel = async (newModel) => {
    const nextList = [...(config.cloudModels || []), newModel];
    if (window.go?.handlers?.SettingsHandler?.SaveCloudModels) {
      await window.go.handlers.SettingsHandler.SaveCloudModels(nextList);
    }
    localStorage.setItem('familia_llm_mode', 'cloud');
    await patchConfigField({
      cloudModels: nextList,
      activeCloudModelId: newModel.id,
      llmProviderMode: 'cloud',
      llmServerUrl: newModel.endpointUrl,
      llmApiKey: newModel.apiKey,
      llmModel: newModel.model
    });
  };

  const handleDeleteCloudModel = async (id) => {
    const nextList = (config.cloudModels || []).filter((m) => m.id !== id);
    if (window.go?.handlers?.SettingsHandler?.SaveCloudModels) {
      await window.go.handlers.SettingsHandler.SaveCloudModels(nextList);
    }
    const nextActiveId =
      config.activeCloudModelId === id ? nextList[0]?.id || '' : config.activeCloudModelId;
    await patchConfigField({
      cloudModels: nextList,
      activeCloudModelId: nextActiveId
    });
  };

  const handleVerifyLlmConnection = async () => {
    const isLocal = config.llmProviderMode !== 'cloud';
    const activeCloud =
      (config.cloudModels || []).find((m) => m.id === config.activeCloudModelId) ||
      (config.cloudModels || [])[0] ||
      null;

    const localEndpoint = `http://localhost:${llamaRunner.llamaConfig.port || 8080}/v1/chat/completions`;
    const endpoint = isLocal
      ? localEndpoint
      : activeCloud?.endpointUrl || config.llmServerUrl || '';
    const apiKey = isLocal ? '' : activeCloud?.apiKey || config.llmApiKey || '';
    const model = isLocal ? '' : activeCloud?.model || config.llmModel || '';

    setLlmVerifyState({ loading: true, ok: false, msg: 'Verifying connection...' });
    try {
      if (window.go?.handlers?.SettingsHandler?.VerifyLlmConnection) {
        const res = await window.go.handlers.SettingsHandler.VerifyLlmConnection(
          isLocal ? 'local' : 'cloud',
          endpoint,
          apiKey,
          model
        );
        setLlmVerifyState({
          loading: false,
          ok: Boolean(res?.ok),
          msg: res?.message || (res?.ok ? 'Connected' : 'Verification failed')
        });
      } else {
        setLlmVerifyState({ loading: false, ok: true, msg: 'Ready' });
      }
    } catch (e) {
      setLlmVerifyState({
        loading: false,
        ok: false,
        msg: e?.message || String(e)
      });
    }
  };

  const handleSaveCloudStt = async (e) => {
    e?.preventDefault();
    setSttSkipped(false);
    await patchConfigField({
      sttProviderMode: 'cloud',
      sttCloudProvider: sttCloudDraft.provider,
      sttCloudEndpoint: sttCloudDraft.endpoint,
      sttCloudApiKey: sttCloudDraft.apiKey,
      sttCloudModel: sttCloudDraft.model
    });
    setSttCloudSaved(true);
    setTimeout(() => setSttCloudSaved(false), 2500);
  };

  const handleSaveCloudTts = async (e) => {
    e?.preventDefault();
    setTtsSkipped(false);
    await patchConfigField({
      ttsProviderMode: 'cloud',
      ttsCloudProvider: ttsCloudDraft.provider,
      ttsCloudEndpoint: ttsCloudDraft.endpoint,
      ttsCloudApiKey: ttsCloudDraft.apiKey,
      ttsCloudModel: ttsCloudDraft.model,
      ttsCloudVoice: ttsCloudDraft.voice
    });
    setTtsCloudSaved(true);
    setTimeout(() => setTtsCloudSaved(false), 2500);
  };

  const handleTestWebConnection = async () => {
    setWebTestState({ loading: true, ok: false, msg: '' });
    try {
      if (window.go?.handlers?.SettingsHandler?.TestConnection) {
        const [ok, msg] = await window.go.handlers.SettingsHandler.TestConnection(
          config.searchServerUrl || ''
        );
        setWebTestState({ loading: false, ok: Boolean(ok), msg: msg || '' });
      }
    } catch (e) {
      setWebTestState({ loading: false, ok: false, msg: e?.message || String(e) });
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      const normalizedLocalUrl = `http://localhost:${llamaRunner.llamaConfig.port || 8080}/v1/chat/completions`;
      const finalPatch = {
        persona: config.persona,
        llmProviderMode: config.llmProviderMode || 'local',
        llmServerUrl:
          config.llmProviderMode === 'cloud'
            ? config.llmServerUrl
            : normalizedLocalUrl,
        llmModel: config.llmModel,
        llmApiKey: config.llmApiKey,
        activeCloudModelId: config.activeCloudModelId,
        cloudModels: config.cloudModels,
        sttProviderMode: config.sttProviderMode || 'local',
        sttCloudProvider: sttCloudDraft.provider,
        sttCloudEndpoint: sttCloudDraft.endpoint,
        sttCloudApiKey: sttCloudDraft.apiKey,
        sttCloudModel: sttCloudDraft.model,
        ttsProviderMode: config.ttsProviderMode || 'local',
        ttsCloudProvider: ttsCloudDraft.provider,
        ttsCloudEndpoint: ttsCloudDraft.endpoint,
        ttsCloudApiKey: ttsCloudDraft.apiKey,
        ttsCloudModel: ttsCloudDraft.model,
        ttsCloudVoice: ttsCloudDraft.voice,
        searchServerUrl: config.searchServerUrl,
        onboardingCompleted: true
      };

      let saved = { ...config, ...finalPatch };
      try {
        if (window.go?.handlers?.SettingsHandler?.PatchConfig) {
          const merged = await window.go.handlers.SettingsHandler.PatchConfig(finalPatch);
          if (merged) saved = merged;
        } else if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
          await window.go.handlers.SettingsHandler.SaveConfig(saved);
        }
      } catch (patchErr) {
        console.warn('[Onboarding] PatchConfig failed, falling back to SaveConfig:', patchErr);
        if (window.go?.handlers?.SettingsHandler?.SaveConfig) {
          await window.go.handlers.SettingsHandler.SaveConfig(saved);
        }
      }

      if (onConfigSaved) {
        onConfigSaved(saved);
      }
      onClose?.();
    } catch (err) {
      console.error('[Onboarding] Failed finishing setup:', err);
      onClose?.();
    } finally {
      setSaving(false);
    }
  };

  const canAdvance = () => {
    if (step === 1) {
      return Boolean(config.persona?.userName?.trim() && config.persona?.characterName?.trim());
    }
    if (step === 6) {
      return Boolean(llmVerifyState?.ok);
    }
    return true;
  };

  const isOptionalStep = step === 7 || step === 8 || step === 9;

  const handleSkipStep = () => {
    if (step === 7) setSttSkipped(true);
    if (step === 8) setTtsSkipped(true);
    if (step === 9) setWebSkipped(true);
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  };

  const handleNext = () => {
    if (step === 7) setSttSkipped(false);
    if (step === 8) setTtsSkipped(false);
    if (step === 9) setWebSkipped(false);
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
    }
  };

  const renderStepContent = () => {
    if (step === 1) {
      return (
        <IdentityStep
          userName={config.persona?.userName || ''}
          characterName={config.persona?.characterName || ''}
          onChangeUserName={(v) => updatePersonaField('userName', v)}
          onChangeCharacterName={(v) => updatePersonaField('characterName', v)}
        />
      );
    }

    const personaFields = ['personality', 'appearance', 'rolePurpose', 'additionalNotes'];
    if (step >= 2 && step <= 5) {
      const field = personaFields[step - 2];
      const meta = PERSONA_STEP_PRESETS[field];
      return (
        <PersonaStep
          title={meta.title}
          subtitle={meta.subtitle}
          placeholder={meta.placeholder}
          suggestions={meta.suggestions}
          value={config.persona?.[field] || ''}
          onChange={(v) => updatePersonaField(field, v)}
        />
      );
    }

    if (step === 6) {
      return (
        <LlmSetupStep
          llmProviderMode={config.llmProviderMode}
          onModeChange={handleLlmModeChange}
          llamaConfig={llamaRunner.llamaConfig}
          llamaStatus={llamaRunner.llamaStatus}
          llamaDetected={llamaRunner.llamaDetected}
          llamaPathError={llamaRunner.llamaPathError}
          llamaLoading={llamaRunner.llamaLoading}
          llamaActionMsg={llamaRunner.llamaActionMsg}
          llamaEngineInstaller={llamaRunner.llamaEngineInstaller}
          onSelectLlamaFolder={llamaRunner.handleSelectLlamaFolder}
          onLlamaPathChange={(p) => llamaRunner.handleLlamaConfigChange('llamaPath', p)}
          onVerifyLlamaPath={llamaRunner.verifyAndLoadLlamaFolder}
          onLlamaConfigChange={llamaRunner.handleLlamaConfigChange}
          onStartLlama={llamaRunner.handleStartLlama}
          onStopLlama={llamaRunner.handleStopLlama}
          onSelectActiveLlamaModel={llamaRunner.handleSelectActiveLlamaModel}
          onAddLlamaModelPreset={llamaRunner.handleAddLlamaModelPreset}
          onDeleteLlamaModelPreset={llamaRunner.handleDeleteLlamaModelPreset}
          cloudModels={config.cloudModels}
          activeCloudModelId={config.activeCloudModelId}
          onSelectCloudModel={handleSelectCloudModel}
          onAddCloudModel={handleAddCloudModel}
          onDeleteCloudModel={handleDeleteCloudModel}
          llmVerifyState={llmVerifyState}
          onVerifyLlmConnection={handleVerifyLlmConnection}
        />
      );
    }

    if (step === 7) {
      return (
        <VoiceSetupStep
          kind="stt"
          mode={config.sttProviderMode}
          onModeChange={(m) => {
            setSttSkipped(false);
            patchConfigField({ sttProviderMode: m });
          }}
          sttConfig={sttRunner.sttConfig}
          sttStatus={sttRunner.sttStatus}
          whisperDetected={sttRunner.whisperDetected}
          whisperPathError={sttRunner.whisperPathError}
          sttLoading={sttRunner.sttLoading}
          sttActionMsg={sttRunner.sttActionMsg}
          whisperEngineInstaller={sttRunner.whisperEngineInstaller}
          onSelectWhisperFolder={sttRunner.handleSelectWhisperFolder}
          onWhisperPathChange={(p) => sttRunner.handleSttRunnerConfigChange('whisperPath', p)}
          onVerifyWhisperPath={sttRunner.verifyAndLoadWhisperFolder}
          onSttConfigChange={sttRunner.handleSttRunnerConfigChange}
          onStartWhisper={sttRunner.handleStartWhisper}
          onStopWhisper={sttRunner.handleStopWhisper}
          onSelectActiveWhisperModel={sttRunner.handleSelectActiveWhisperModel}
          onDownloadWhisperModel={sttRunner.handleDownloadWhisperModel}
          onDeleteWhisperModel={sttRunner.handleDeleteWhisperModel}
          sttCloudDraft={sttCloudDraft}
          setSttCloudDraft={setSttCloudDraft}
          sttCloudSaved={sttCloudSaved}
          onSaveCloudStt={handleSaveCloudStt}
        />
      );
    }

    if (step === 8) {
      return (
        <VoiceSetupStep
          kind="tts"
          mode={config.ttsProviderMode}
          onModeChange={(m) => {
            setTtsSkipped(false);
            patchConfigField({ ttsProviderMode: m });
          }}
          ttsConfig={ttsRunner.ttsConfig}
          ttsStatus={ttsRunner.ttsStatus}
          piperDetected={ttsRunner.piperDetected}
          piperBinaryName={ttsRunner.piperBinaryName}
          piperPathError={ttsRunner.piperPathError}
          ttsLoading={ttsRunner.ttsLoading}
          ttsActionMsg={ttsRunner.ttsActionMsg}
          isTestingTts={ttsRunner.isTestingTts}
          piperEngineInstaller={ttsRunner.piperEngineInstaller}
          onSelectPiperFolder={ttsRunner.handleSelectPiperFolder}
          onPiperPathChange={(p) => ttsRunner.handleTtsRunnerConfigChange('piperPath', p)}
          onVerifyPiperPath={(p) => ttsRunner.verifyAndLoadPiperFolder(p, true)}
          onSelectActivePiperModel={ttsRunner.handleSelectActivePiperModel}
          onDownloadPiperModel={ttsRunner.handleDownloadPiperModel}
          onDeletePiperModel={ttsRunner.handleDeletePiperModel}
          onTestVoice={ttsRunner.handleTestVoice}
          ttsCloudDraft={ttsCloudDraft}
          setTtsCloudDraft={setTtsCloudDraft}
          ttsCloudSaved={ttsCloudSaved}
          onSaveCloudTts={handleSaveCloudTts}
        />
      );
    }

    if (step === 9) {
      return (
        <WebAccessStep
          searchServerUrl={config.searchServerUrl || ''}
          onChangeUrl={(v) => {
            setWebSkipped(false);
            setWebTestState(null);
            setConfig((prev) => ({ ...prev, searchServerUrl: v }));
          }}
          testState={webTestState}
          onTestConnection={handleTestWebConnection}
        />
      );
    }

    const activeCloud =
      (config.cloudModels || []).find((m) => m.id === config.activeCloudModelId) ||
      (config.cloudModels || [])[0];
    const llmSummary =
      config.llmProviderMode === 'cloud'
        ? `Cloud (${activeCloud?.alias || activeCloud?.model || 'Configured'})`
        : `Local (${llamaRunner.llamaConfig.activeModel || 'llama-server'})`;
    const sttSummary = sttSkipped
      ? 'Skipped'
      : config.sttProviderMode === 'cloud'
        ? `Cloud (${sttCloudDraft.model})`
        : sttRunner.whisperDetected
          ? `Local (${sttRunner.sttConfig.activeModel || 'whisper.cpp'})`
          : 'Not configured yet (can set in Settings)';
    const ttsSummary = ttsSkipped
      ? 'Skipped'
      : config.ttsProviderMode === 'cloud'
        ? `Cloud (${ttsCloudDraft.voice || ttsCloudDraft.model})`
        : ttsRunner.piperDetected
          ? `Local (${ttsRunner.ttsConfig.activeModel || 'Piper'})`
          : 'Not configured yet (can set in Settings)';
    const webSummary =
      webSkipped || !config.searchServerUrl?.trim()
        ? 'Skipped'
        : config.searchServerUrl.trim();

    return (
      <CompletionStep
        userName={config.persona?.userName}
        characterName={config.persona?.characterName}
        llmSummary={llmSummary}
        sttSummary={sttSummary}
        ttsSummary={ttsSummary}
        webSummary={webSummary}
      />
    );
  };

  const progressPct = Math.round((step / TOTAL_STEPS) * 100);

  return (
    <div
      data-interactive-ui="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 select-none text-gray-900"
    >
      <div className="w-full max-w-xl bg-white text-gray-900 rounded-2xl shadow-2xl border border-gray-200 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header & Progress */}
        <div className="px-5 pt-4 pb-3 border-b border-gray-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-black" />
              <span className="text-sm font-semibold text-gray-900">
                Welcome to Familia Setup
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-gray-500">
                Step {step} of {TOTAL_STEPS}
              </span>
              {config.onboardingCompleted && (
                <button
                  type="button"
                  onClick={onClose}
                  title="Close Setup Wizard"
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-black transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {renderStepContent()}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3.5 border-t border-gray-100 bg-gray-50/70 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1 || saving}
            className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-100 active:scale-95 transition-all cursor-pointer flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ChevronLeft size={14} />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            {isOptionalStep && (
              <button
                type="button"
                onClick={handleSkipStep}
                disabled={saving}
                className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-xs font-medium text-gray-600 hover:text-black hover:bg-gray-100 active:scale-95 transition-all cursor-pointer"
              >
                Skip for now
              </button>
            )}

            {step < TOTAL_STEPS ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={!canAdvance()}
                className="px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 active:scale-95 transition-all cursor-pointer flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check size={14} />
                <span>{saving ? 'Saving...' : 'Finish & Start Chatting'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
