import { User } from 'lucide-react';

export default function PersonaSection({ persona, onChange }) {
  const currentPersona = persona || {};

  return (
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
            value={currentPersona.characterName || ''}
            onChange={(e) => onChange('characterName', e.target.value)}
            placeholder="e.g. Familia"
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">User Name</label>
          <input
            type="text"
            value={currentPersona.userName || ''}
            onChange={(e) => onChange('userName', e.target.value)}
            placeholder="e.g. Juna"
            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Personality</label>
        <textarea
          rows={2}
          value={currentPersona.personality || ''}
          onChange={(e) => onChange('personality', e.target.value)}
          placeholder="Describe character attitude, vibe, and mannerisms..."
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Visual Appearance</label>
        <textarea
          rows={2}
          value={currentPersona.appearance || ''}
          onChange={(e) => onChange('appearance', e.target.value)}
          placeholder="Hair color, clothes, glasses, and visual features..."
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Role & Working Relationship</label>
        <input
          type="text"
          value={currentPersona.rolePurpose || ''}
          onChange={(e) => onChange('rolePurpose', e.target.value)}
          placeholder="e.g. Coding assistant, study companion, day-to-day partner"
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Additional Guidelines</label>
        <textarea
          rows={2}
          value={currentPersona.additionalNotes || ''}
          onChange={(e) => onChange('additionalNotes', e.target.value)}
          placeholder="Any specific instructions, language preferences, or quirks..."
          className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-black resize-none"
        />
      </div>
    </div>
  );
}

