import { KIND_MAP } from './logic.js'

const COLORS = {
  red: '#c0281e',
  green: '#1b7a45',
  blue: '#1f5fa8',
  dark: '#23304f',
}

// 筒子：按传统麻将的圆饼排列，每个元素 [圆心 x, 圆心 y, 半径, 颜色]
const DOT_PATTERNS = {
  1: [[30, 40, 13, 'red']],
  2: [
    [30, 24, 9, 'green'],
    [30, 56, 9, 'blue'],
  ],
  3: [
    [16, 19, 8, 'blue'],
    [30, 40, 8, 'green'],
    [44, 61, 8, 'red'],
  ],
  4: [
    [19, 24, 8.5, 'blue'],
    [41, 24, 8.5, 'green'],
    [19, 56, 8.5, 'green'],
    [41, 56, 8.5, 'blue'],
  ],
  5: [
    [18, 21, 8, 'blue'],
    [42, 21, 8, 'green'],
    [30, 40, 8.5, 'red'],
    [18, 59, 8, 'green'],
    [42, 59, 8, 'blue'],
  ],
  6: [
    [19, 17, 6.8, 'green'],
    [41, 17, 6.8, 'green'],
    [19, 40, 6.8, 'red'],
    [41, 40, 6.8, 'red'],
    [19, 63, 6.8, 'green'],
    [41, 63, 6.8, 'green'],
  ],
  7: [
    [14, 15, 6.3, 'blue'],
    [30, 27, 6.3, 'blue'],
    [46, 39, 6.3, 'blue'],
    [19, 54, 6.3, 'green'],
    [41, 54, 6.3, 'green'],
    [19, 67, 6.3, 'red'],
    [41, 67, 6.3, 'red'],
  ],
  8: [
    [19, 13, 5.8, 'green'],
    [41, 13, 5.8, 'green'],
    [19, 31, 5.8, 'green'],
    [41, 31, 5.8, 'green'],
    [19, 49, 5.8, 'green'],
    [41, 49, 5.8, 'green'],
    [19, 67, 5.8, 'green'],
    [41, 67, 5.8, 'green'],
  ],
  9: [
    [15, 18, 6.8, 'blue'],
    [30, 18, 6.8, 'green'],
    [45, 18, 6.8, 'red'],
    [15, 40, 6.8, 'green'],
    [30, 40, 6.8, 'red'],
    [45, 40, 6.8, 'green'],
    [15, 62, 6.8, 'red'],
    [30, 62, 6.8, 'green'],
    [45, 62, 6.8, 'blue'],
  ],
}

// 条子：竹节位置 [x, y, 高度, 颜色]
const STICK_PATTERNS = {
  2: [
    [30, 24, 18, 'green'],
    [30, 56, 18, 'blue'],
  ],
  3: [
    [30, 20, 17, 'green'],
    [18, 56, 17, 'green'],
    [42, 56, 17, 'green'],
  ],
  4: [
    [20, 24, 17, 'green'],
    [40, 24, 17, 'blue'],
    [20, 56, 17, 'blue'],
    [40, 56, 17, 'green'],
  ],
  5: [
    [17, 20, 16, 'green'],
    [43, 20, 16, 'blue'],
    [30, 40, 16, 'red'],
    [17, 60, 16, 'blue'],
    [43, 60, 16, 'green'],
  ],
  6: [
    [16, 22, 19, 'green'],
    [30, 22, 19, 'green'],
    [44, 22, 19, 'green'],
    [16, 56, 19, 'blue'],
    [30, 56, 19, 'blue'],
    [44, 56, 19, 'blue'],
  ],
  7: [
    [30, 13, 13, 'red'],
    [16, 36, 15, 'green'],
    [30, 36, 15, 'green'],
    [44, 36, 15, 'green'],
    [16, 62, 15, 'green'],
    [30, 62, 15, 'green'],
    [44, 62, 15, 'green'],
  ],
  8: [
    [20, 13, 12, 'green'],
    [40, 13, 12, 'green'],
    [20, 31, 12, 'blue'],
    [40, 31, 12, 'blue'],
    [20, 49, 12, 'green'],
    [40, 49, 12, 'green'],
    [20, 67, 12, 'blue'],
    [40, 67, 12, 'blue'],
  ],
  9: [
    [15, 16, 16, 'green'],
    [30, 16, 16, 'green'],
    [45, 16, 16, 'green'],
    [15, 40, 16, 'blue'],
    [30, 40, 16, 'blue'],
    [45, 40, 16, 'blue'],
    [15, 64, 16, 'red'],
    [30, 64, 16, 'red'],
    [45, 64, 16, 'red'],
  ],
}

const HONOR_CHARS = {
  east: '東',
  south: '南',
  west: '西',
  north: '北',
  zhong: '中',
  fa: '發',
}

const HONOR_COLORS = {
  east: 'dark',
  south: 'dark',
  west: 'dark',
  north: 'dark',
  zhong: 'red',
  fa: 'green',
}

function WanFace({ info }) {
  return (
    <g>
      <text
        x="30"
        y="26"
        className="tile-char"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="27"
        fill={COLORS.dark}
      >
        {info.num}
      </text>
      <text
        x="30"
        y="61"
        className="tile-char"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="32"
        fill={COLORS.red}
      >
        萬
      </text>
    </g>
  )
}

function TongFace({ rank }) {
  const dots = DOT_PATTERNS[rank] || []
  return (
    <g>
      {dots.map(([x, y, r, color], index) => (
        <g key={index}>
          <circle cx={x} cy={y} r={r} fill={COLORS[color]} stroke="rgba(60, 30, 18, 0.35)" strokeWidth="0.7" />
          <circle cx={x} cy={y} r={r * 0.62} fill="#fffdf4" />
          <circle cx={x} cy={y} r={r * 0.28} fill={COLORS[color]} />
        </g>
      ))}
    </g>
  )
}

function Stick({ x, y, h, color, width = 5.4 }) {
  const top = y - h / 2
  const left = x - width / 2
  return (
    <g>
      <rect
        x={left}
        y={top}
        width={width}
        height={h}
        rx={width / 2.3}
        fill={COLORS[color]}
        stroke="rgba(40, 25, 15, 0.38)"
        strokeWidth="0.6"
      />
      <path
        d={`M${left} ${y - h / 5} H${left + width} M${left} ${y + h / 5} H${left + width}`}
        stroke="#fff8e8"
        strokeWidth="0.9"
        opacity="0.78"
        fill="none"
      />
    </g>
  )
}

function BirdFace() {
  return (
    <g>
      {/* 尾羽 */}
      <path d="M19 45 C14 39 11 33 9 27 C14 32 18 37 22 42 Z" fill={COLORS.red} />
      <path d="M18 51 C13 51 8 49 5 46 C11 46 16 47 21 49 Z" fill={COLORS.green} />
      <path d="M19 57 C15 61 11 64 7 66 C10 61 14 57 18 54 Z" fill={COLORS.red} />
      {/* 身体、腹部、翅膀 */}
      <ellipse cx="28" cy="48" rx="14" ry="16" transform="rotate(-10 28 48)" fill={COLORS.green} />
      <ellipse cx="31" cy="53" rx="7.5" ry="9.5" fill="#f6e6c4" opacity="0.92" />
      <path d="M17 43 C23 35 33 36 37 44 C31 50 23 52 17 48 Z" fill="#15643a" />
      <path d="M21 44 C25 40 30 40 34 43" stroke="#7cc69b" strokeWidth="1.1" fill="none" opacity="0.7" />
      {/* 头、冠、喙、眼睛 */}
      <circle cx="37" cy="25" r="8.6" fill={COLORS.green} />
      <path d="M33 18 C32 12 35 9 38 13 C40 9 44 10 43 16 C45 15 47 18 45 20 Z" fill={COLORS.red} />
      <path d="M45 25 L54 28 L45 31 Z" fill="#d9822b" stroke="#a55a14" strokeWidth="0.7" />
      <circle cx="40" cy="23" r="2.7" fill="#fffdf4" />
      <circle cx="40.7" cy="23" r="1.25" fill="#1c1a17" />
      <circle cx="41.2" cy="22.4" r="0.45" fill="#ffffff" />
    </g>
  )
}

function TiaoFace({ rank }) {
  if (rank === 1) return <BirdFace />
  const sticks = STICK_PATTERNS[rank] || []
  return (
    <g>
      {sticks.map(([x, y, h, color], index) => (
        <Stick key={index} x={x} y={y} h={h} color={color} />
      ))}
    </g>
  )
}

function HonorFace({ kind }) {
  if (kind === 'bai') {
    return (
      <g fill="none" stroke={COLORS.blue}>
        <rect x="12" y="14" width="36" height="52" rx="4" strokeWidth="2.6" />
        <rect x="17" y="19" width="26" height="42" rx="2" strokeWidth="1.2" opacity="0.75" />
      </g>
    )
  }
  const char = HONOR_CHARS[kind]
  const fontSize = kind === 'fa' ? 37 : 40
  return (
    <text
      x="30"
      y="41"
      className="tile-char"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={fontSize}
      fill={COLORS[HONOR_COLORS[kind]]}
    >
      {char}
    </text>
  )
}

export default function TileFace({ kind }) {
  const info = KIND_MAP[kind]
  if (!info) return null
  let content
  if (info.suit === 'honor') content = <HonorFace kind={kind} />
  else if (info.suit === 'wan') content = <WanFace info={info} />
  else if (info.suit === 'tong') content = <TongFace rank={info.rank} />
  else content = <TiaoFace rank={info.rank} />
  return (
    <svg className="tile-svg" viewBox="0 0 60 80" role="img" aria-label={kindLabel(info)}>
      {content}
    </svg>
  )
}

function kindLabel(info) {
  if (info.suit === 'honor') return info.num
  if (info.suit === 'wan') return `${info.num}萬`
  if (info.suit === 'tong') return `${info.num}筒`
  return `${info.num}条`
}
