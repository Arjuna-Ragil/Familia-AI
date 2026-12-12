const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeHexColor(value, fallback = '#ec4899') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (HEX_COLOR_RE.test(trimmed)) return trimmed.toLowerCase();
  return fallback;
}

export default function CursorGraphic({
  mode = 'default',
  color = '#ec4899',
  customImageUrl = '',
  size = 28
}) {
  if (mode === 'custom' && customImageUrl) {
    return (
      <img
        src={customImageUrl}
        alt="Custom virtual cursor"
        draggable={false}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          objectPosition: 'top left'
        }}
        className="block select-none pointer-events-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
      />
    );
  }

  const fillColor = normalizeHexColor(color, '#ec4899');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ transform: 'translate(-1px, -1px)' }}
      className="block select-none pointer-events-none overflow-visible drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]"
    >
      <path
        d="M1 1L1 18.5L5.4 14.3L8.8 21.5L11.6 20.2L8.2 13L14.5 13L1 1Z"
        fill={fillColor}
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}
