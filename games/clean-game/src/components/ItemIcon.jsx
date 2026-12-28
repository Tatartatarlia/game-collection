function Svg({ children }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="item-svg">
      {children}
    </svg>
  )
}

const ICONS = {
  inkstone: (
    <Svg>
      <ellipse cx="32" cy="40" rx="20" ry="10" fill="#4b4f57" />
      <path d="M14 36c2-12 10-18 18-18s16 6 18 18c-4 4-12 6-18 6s-14-2-18-6z" fill="#2f333a" />
      <ellipse cx="32" cy="30" rx="12" ry="6" fill="#1c1f24" />
      <rect x="40" y="18" width="10" height="4" rx="1" transform="rotate(28 40 18)" fill="#6b7280" />
    </Svg>
  ),
  paper: (
    <Svg>
      <path d="M18 12h22l10 10v30H18z" fill="#f3e2b8" stroke="#c4a36a" strokeWidth="2" />
      <path d="M40 12v10h10" fill="#e6d09a" />
      <path d="M24 30h18M24 36h16M24 42h12" stroke="#b0894f" strokeWidth="2" />
    </Svg>
  ),
  candle: (
    <Svg>
      <ellipse cx="32" cy="50" rx="14" ry="5" fill="#8a5a32" />
      <rect x="26" y="24" width="12" height="26" rx="2" fill="#f4efe4" />
      <rect x="26" y="24" width="12" height="6" fill="#e7d7b8" />
      <path d="M32 10c4 6 4 10 0 14-4-4-4-8 0-14z" fill="#f0a202" />
      <path d="M32 14c2 3 2 5 0 7-2-2-2-4 0-7z" fill="#ffe08a" />
    </Svg>
  ),
  vase: (
    <Svg>
      <path d="M26 12h12l-2 8c8 4 12 12 12 20 0 10-8 16-16 16s-16-6-16-16c0-8 4-16 12-20z" fill="#d9eef2" stroke="#7aa7b3" strokeWidth="2" />
      <path d="M24 28c6 3 10 3 16 0" stroke="#8fbfc9" strokeWidth="2" />
      <ellipse cx="32" cy="14" rx="7" ry="3" fill="#c5e4ea" />
    </Svg>
  ),
  scroll: (
    <Svg>
      <rect x="16" y="16" width="32" height="32" rx="3" fill="#f6e7c1" stroke="#b0894f" strokeWidth="2" />
      <rect x="12" y="14" width="8" height="36" rx="4" fill="#c9a36a" />
      <rect x="44" y="14" width="8" height="36" rx="4" fill="#c9a36a" />
      <path d="M24 26h16M24 32h16M24 38h10" stroke="#a67c45" strokeWidth="2" />
    </Svg>
  ),
  kite: (
    <Svg>
      <path d="M32 8l16 18-16 22L16 26z" fill="#f2c14e" stroke="#d08a1a" strokeWidth="2" />
      <path d="M32 8v40M16 26h32" stroke="#d08a1a" strokeWidth="1.5" />
      <path d="M32 48c0 6 6 8 8 12" stroke="#c45c4a" strokeWidth="2" fill="none" />
      <circle cx="42" cy="60" r="2" fill="#c45c4a" />
    </Svg>
  ),
  book: (
    <Svg>
      <path d="M14 16h16c4 0 6 2 6 6v28H20c-4 0-6-2-6-6z" fill="#2f5f9a" />
      <path d="M50 16H34c-4 0-6 2-6 6v28h16c4 0 6-2 6-6z" fill="#3d78bd" />
      <path d="M32 22v28" stroke="#dbeafe" strokeWidth="2" />
      <path d="M20 26h8M20 32h8M38 26h8M38 32h8" stroke="#dbeafe" strokeWidth="2" />
    </Svg>
  ),
  celadon: (
    <Svg>
      <ellipse cx="32" cy="46" rx="16" ry="6" fill="#7faf8a" />
      <path d="M16 34c0 10 7 16 16 16s16-6 16-16H16z" fill="#8fbf97" />
      <ellipse cx="32" cy="34" rx="16" ry="6" fill="#b7d8bc" />
      <path d="M22 22c2-8 18-8 20 0" fill="#9dcaa4" />
      <circle cx="32" cy="20" r="3" fill="#6f9d78" />
    </Svg>
  ),
  bluebowl: (
    <Svg>
      <ellipse cx="32" cy="44" rx="18" ry="7" fill="#7eb6d9" />
      <path d="M14 32c0 12 8 18 18 18s18-6 18-18H14z" fill="#5aa0cc" />
      <ellipse cx="32" cy="32" rx="18" ry="7" fill="#d7eef8" />
      <path d="M20 32c4 3 20 3 24 0" stroke="#7eb6d9" strokeWidth="2" />
    </Svg>
  ),
  bottle: (
    <Svg>
      <rect x="28" y="10" width="8" height="10" rx="2" fill="#c45c4a" />
      <path d="M24 22h16l4 8v20c0 4-4 8-12 8s-12-4-12-8V30z" fill="#7dcea0" stroke="#3d8b62" strokeWidth="2" />
      <path d="M24 36h16" stroke="#e8fff1" strokeWidth="2" />
    </Svg>
  ),
  fan: (
    <Svg>
      <path d="M32 50 L12 22 A24 24 0 0 1 52 22 Z" fill="#d64545" />
      <path d="M32 50 L18 24 M32 50 L26 20 M32 50 L32 18 M32 50 L38 20 M32 50 L46 24" stroke="#f6d27a" strokeWidth="1.5" />
      <circle cx="32" cy="50" r="3" fill="#8a5a32" />
    </Svg>
  ),
  ingot: (
    <Svg>
      <path d="M12 34c4-10 12-14 20-14s16 4 20 14c-2 8-10 14-20 14s-18-6-20-14z" fill="#f0c14b" stroke="#c4921a" strokeWidth="2" />
      <path d="M20 32c4-4 8-6 12-6s8 2 12 6" stroke="#ffe9a3" strokeWidth="2" />
    </Svg>
  ),
  lotus: (
    <Svg>
      <ellipse cx="32" cy="46" rx="16" ry="6" fill="#6aa56f" />
      <path d="M32 18c6 8 6 16 0 22-6-6-6-14 0-22z" fill="#f4a6c1" />
      <path d="M18 28c8 2 12 8 14 16-10-2-16-8-14-16z" fill="#ef8fb0" />
      <path d="M46 28c-8 2-12 8-14 16 10-2 16-8 14-16z" fill="#ef8fb0" />
      <circle cx="32" cy="34" r="3" fill="#f6d27a" />
    </Svg>
  ),
  bracelet: (
    <Svg>
      <circle cx="32" cy="32" r="16" fill="none" stroke="#5fbf8a" strokeWidth="8" />
      <circle cx="32" cy="32" r="16" fill="none" stroke="#b7ebc9" strokeWidth="3" />
    </Svg>
  ),
  comb: (
    <Svg>
      <rect x="14" y="16" width="36" height="12" rx="3" fill="#c4a36a" />
      <path d="M18 28v22M24 28v22M30 28v22M36 28v22M42 28v22M48 28v22" stroke="#a67c45" strokeWidth="3" />
    </Svg>
  ),
  mirror: (
    <Svg>
      <circle cx="32" cy="28" r="16" fill="#d9e2ea" stroke="#8a93a0" strokeWidth="3" />
      <circle cx="32" cy="28" r="10" fill="#f4f7fa" />
      <rect x="29" y="44" width="6" height="12" rx="2" fill="#8a5a32" />
    </Svg>
  ),
  pearl: (
    <Svg>
      <circle cx="32" cy="32" r="16" fill="#f3f0e8" stroke="#d5cbb8" strokeWidth="2" />
      <circle cx="26" cy="26" r="5" fill="#fff" opacity="0.8" />
    </Svg>
  ),
  knot: (
    <Svg>
      <path d="M32 12c8 0 12 6 12 12 0 8-12 10-12 18 0-8-12-10-12-18 0-6 4-12 12-12z" fill="#c0392b" />
      <path d="M20 28c-6 2-8 8-6 12 6-2 10-6 12-10M44 28c6 2 8 8 6 12-6-2-10-6-12-10" fill="#e74c3c" />
      <circle cx="32" cy="30" r="4" fill="#f6d27a" />
    </Svg>
  ),
  hairpin: (
    <Svg>
      <path d="M18 46 L46 14" stroke="#8a5a32" strokeWidth="3" />
      <circle cx="48" cy="12" r="5" fill="#d64545" />
      <path d="M44 16c4 2 8 2 10-2" stroke="#f6d27a" strokeWidth="2" fill="none" />
    </Svg>
  ),
  teacup: (
    <Svg>
      <path d="M16 24h28v14c0 8-6 14-14 14s-14-6-14-14z" fill="#f4efe4" stroke="#c4a36a" strokeWidth="2" />
      <path d="M44 28h6c4 0 6 3 6 6s-2 6-6 6h-6" fill="none" stroke="#c4a36a" strokeWidth="2" />
      <path d="M22 20c2-4 4-4 6 0M30 18c2-4 4-4 6 0" stroke="#c4a36a" strokeWidth="2" fill="none" />
    </Svg>
  ),
  peony: (
    <Svg>
      <circle cx="32" cy="32" r="8" fill="#f6d27a" />
      <circle cx="32" cy="20" r="8" fill="#e76f8a" />
      <circle cx="22" cy="28" r="8" fill="#ef8aa0" />
      <circle cx="42" cy="28" r="8" fill="#ef8aa0" />
      <circle cx="24" cy="40" r="8" fill="#e76f8a" />
      <circle cx="40" cy="40" r="8" fill="#e76f8a" />
    </Svg>
  ),
  brush: (
    <Svg>
      <rect x="29" y="8" width="6" height="28" rx="2" fill="#8a5a32" />
      <path d="M26 36h12l-2 16c0 4-8 4-8 0z" fill="#2f333a" />
      <rect x="27" y="34" width="10" height="5" fill="#c4a36a" />
    </Svg>
  ),
}

export default function ItemIcon({ type }) {
  return ICONS[type] ?? ICONS.paper
}
