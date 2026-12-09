export default function PersonaStep({
  title,
  subtitle,
  placeholder,
  suggestions = [],
  value = '',
  onChange
}) {
  return (
    <div className="space-y-4 text-left animate-in fade-in duration-150">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
      </div>

      {suggestions.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-gray-500 uppercase tracking-wide">
            Suggestions (click to apply or customize below)
          </span>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((item) => {
              const isSelected = (value || '').trim() === item.value.trim();
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onChange(item.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-black text-white border-black shadow-xs'
                      : 'bg-white text-gray-700 border-gray-300 hover:border-black hover:text-black'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <textarea
          rows={4}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-black/80 resize-y leading-relaxed"
        />
      </div>
    </div>
  );
}
