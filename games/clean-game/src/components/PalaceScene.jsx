export default function PalaceScene() {
  return (
    <div className="palace-scene" aria-hidden="true">
      <svg viewBox="0 0 420 180" className="palace-svg">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c5def0" />
            <stop offset="100%" stopColor="#eef5f8" />
          </linearGradient>
        </defs>
        <rect width="420" height="180" fill="url(#sky)" />
        <ellipse cx="80" cy="48" rx="50" ry="16" fill="#fff" opacity="0.55" />
        <ellipse cx="330" cy="40" rx="60" ry="18" fill="#fff" opacity="0.5" />
        <g fill="#d7c2b0" opacity="0.7">
          <rect x="18" y="92" width="36" height="50" />
          <rect x="60" y="80" width="28" height="62" />
          <rect x="332" y="84" width="30" height="58" />
          <rect x="370" y="96" width="32" height="46" />
        </g>
        <g>
          <path d="M118 118 L210 58 L302 118 Z" fill="#b5523f" />
          <path d="M132 118 L210 70 L288 118 Z" fill="#d36a52" />
          <rect x="150" y="118" width="120" height="36" fill="#c9845a" />
          <rect x="168" y="126" width="18" height="28" fill="#7a3b32" />
          <rect x="234" y="126" width="18" height="28" fill="#7a3b32" />
          <rect x="198" y="124" width="24" height="30" fill="#f0d7a8" />
          <path d="M140 118 H280" stroke="#f0d7a8" strokeWidth="4" />
          <path d="M108 128 L210 78 L312 128" fill="none" stroke="#8d3d32" strokeWidth="3" />
        </g>
        <rect x="0" y="150" width="420" height="30" fill="#efe4d4" />
      </svg>
    </div>
  )
}
