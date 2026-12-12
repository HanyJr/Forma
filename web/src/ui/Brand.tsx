// Forma brand: the "F made of barbell plates" mark + rounded wordmark.
export function Mark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true">
      <defs>
        <linearGradient id="fm-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF9A4D" /><stop offset="1" stop-color="#E2400C" /></linearGradient>
        <radialGradient id="fm-glow" cx=".3" cy=".2" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".25" /><stop offset=".6" stop-color="#fff" stop-opacity="0" /></radialGradient>
      </defs>
      <rect width="1024" height="1024" fill="url(#fm-bg)" />
      <rect width="1024" height="1024" fill="url(#fm-glow)" />
      <g fill="#0C0A09" transform="translate(28 0)">
        <rect x="292" y="236" width="132" height="552" rx="66" />
        <rect x="292" y="236" width="350" height="116" rx="58" />
        <rect x="668" y="180" width="92" height="228" rx="46" />
        <rect x="292" y="468" width="250" height="104" rx="52" />
        <rect x="566" y="428" width="82" height="184" rx="41" />
      </g>
    </svg>
  );
}

export function Brand({ size = 40 }: { size?: number }) {
  return (
    <span class="brand">
      <Mark size={size} />
      <span class="word" style={{ fontSize: `${Math.round(size * 0.78)}px` }}>forma</span>
    </span>
  );
}
