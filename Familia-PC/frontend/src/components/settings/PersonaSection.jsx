import { useState, useEffect } from 'react';
import { User, Check, RefreshCw } from 'lucide-react';

export default function PersonaSection({ persona, onSave, onChange }) {
  const currentPersona = persona || {};

  const [draft, setDraft] = useState({
    characterName: currentPersona.characterName || '',
    userName: currentPersona.userName || '',
    personality: currentPersona.personality || '',
    appearance: currentPersona.appearance || '',
    rolePurpose: currentPersona.rolePurpose || '',
    additionalNotes: currentPersona.additionalNotes || ''
  });

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (persona) {
      setDraft({
        characterName: persona.characterName || '',
        userName: persona.userName || '',
        personality: persona.personality || '',
        appearance: persona.appearance || '',
        rolePurpose: persona.rolePurpose || '',
        additionalNotes: persona.additionalNotes || ''
      });
    }
  }, [
    persona?.characterName,
    persona?.userName,
    persona?.personality,
    persona?.appearance,
    persona?.rolePurpose,
    persona?.additionalNotes
  ]);

  const isDirty = (
    (draft.characterName ?? '') !== (currentPersona.characterName ?? '') ||
    (draft.userName ?? '') !== (currentPersona.userName ?? '') ||
    (draft.personality ?? '') !== (currentPersona.personality ?? '') ||
    (draft.appearance ?? '') !== (currentPersona.appearance ?? '') ||
    (draft.rolePurpose ?? '') !== (currentPersona.rolePurpose ?? '') ||
    (draft.additionalNotes ?? '') !== (currentPersona.additionalNotes ?? '')
  );

  const handleChange = (field, val) => {
    setDraft(prev => ({
      ...prev,
      [field]: val
    }));
    if (onChange) {
      onChange(field, val);
    }
  };

  const handleCancel = () => {
    setDraft({
      characterName: currentPersona.characterName || '',
      userName: currentPersona.userName || '',
      personality: currentPersona.personality || '',
      appearance: currentPersona.appearance || '',
      rolePurpose: currentPersona.rolePurpose || '',
      additionalNotes: currentPersona.additionalNotes || ''
    });
  };

  const handleSave = async () => {
    if (!onSave) return;
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await onSave(draft);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      alert('Gagal menyimpan persona: ' + (err.message || err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white/70 border border-gray-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 font-semibold text-gray-700 border-b border-gray-100 pb-2">
        <span>Character & Persona</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Character Name</label>
          <input
            type="text"
            value={draft.characterName}
            onChange={(e) => handleChange('characterName', e.target.value)}
            placeholder="e.g. Familia"
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">User Name</label>
          <input
            type="text"
            value={draft.userName}
            onChange={(e) => handleChange('userName', e.target.value)}
            placeholder="e.g. Juna"
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Personality</label>
        <textarea
          rows={2}
          value={draft.personality}
          onChange={(e) => handleChange('personality', e.target.value)}
          placeholder="Describe character attitude, vibe, and mannerisms..."
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Visual Appearance</label>
        <textarea
          rows={2}
          value={draft.appearance}
          onChange={(e) => handleChange('appearance', e.target.value)}
          placeholder="Hair color, clothes, glasses, and visual features..."
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Role & Working Relationship</label>
        <input
          type="text"
          value={draft.rolePurpose}
          onChange={(e) => handleChange('rolePurpose', e.target.value)}
          placeholder="e.g. Coding assistant, study companion, day-to-day partner"
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Additional Guidelines</label>
        <textarea
          rows={2}
          value={draft.additionalNotes}
          onChange={(e) => handleChange('additionalNotes', e.target.value)}
          placeholder="Any specific instructions, language preferences, or quirks..."
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
        />
      </div>

      {/* Action Bar (Only shows when dirty or saving/success) */}
      {(isDirty || saveSuccess) && (
        <div className="flex items-center justify-between pt-2 border-t border-gray-100 animate-in fade-in duration-150">
          <div>
            {saveSuccess && (
              <span className="text-xs font-semibold text-green-600 flex items-center gap-1 animate-in fade-in duration-150">
                <Check size={13} />
                <span>Persona saved</span>
              </span>
            )}
          </div>
          {isDirty && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancel}
                disabled={isSaving}
                className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-3.5 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
              >
                {isSaving && <RefreshCw size={12} className="animate-spin" />}
                <span>Save</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
