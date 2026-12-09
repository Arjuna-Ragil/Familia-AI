import { User, Sparkles } from 'lucide-react';

export default function IdentityStep({
  userName = '',
  characterName = '',
  onChangeUserName,
  onChangeCharacterName
}) {
  return (
    <div className="space-y-5 text-left animate-in fade-in duration-150">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">
          Let&apos;s get acquainted first
        </h3>
        <p className="text-xs text-gray-500 mt-1">
          Tell your companion who you are and give your Familia a name.
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-xs font-medium text-gray-700 flex items-center gap-1.5 mb-1.5">
            <User size={13} className="text-gray-500" />
            <span>What should I call you?</span>
          </label>
          <input
            type="text"
            value={userName}
            onChange={(e) => onChangeUserName(e.target.value)}
            placeholder="Your name or nickname..."
            autoFocus
            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-black/80"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-gray-700 flex items-center gap-1.5 mb-1.5">
            <Sparkles size={13} className="text-gray-500" />
            <span>What do you want to name your Familia?</span>
          </label>
          <input
            type="text"
            value={characterName}
            onChange={(e) => onChangeCharacterName(e.target.value)}
            placeholder="Familia"
            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-black/80"
          />
        </div>
      </div>
    </div>
  );
}
