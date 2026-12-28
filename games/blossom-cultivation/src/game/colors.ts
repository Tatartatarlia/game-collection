import { COLOR_IDS, type ColorId } from './types'

export const COLOR_META: Record<
  ColorId,
  { name: string; petal: string; petalDeep: string; bud: string; glow: string }
> = {
  red: {
    name: '红',
    petal: '#ef4d5a',
    petalDeep: '#c6283a',
    bud: '#ffd0d4',
    glow: 'rgba(239, 77, 90, 0.55)',
  },
  yellow: {
    name: '黄',
    petal: '#f2c53d',
    petalDeep: '#d39a12',
    bud: '#fff1b8',
    glow: 'rgba(242, 197, 61, 0.55)',
  },
  pink: {
    name: '粉',
    petal: '#f4a0c4',
    petalDeep: '#e06a9a',
    bud: '#ffe4f0',
    glow: 'rgba(244, 160, 196, 0.55)',
  },
  green: {
    name: '绿',
    petal: '#5ecf78',
    petalDeep: '#2f9a4e',
    bud: '#d9f8e0',
    glow: 'rgba(94, 207, 120, 0.55)',
  },
  lightBlue: {
    name: '浅蓝',
    petal: '#7ed0f0',
    petalDeep: '#3aa4d4',
    bud: '#e5f7ff',
    glow: 'rgba(126, 208, 240, 0.55)',
  },
  darkBlue: {
    name: '深蓝',
    petal: '#3d6fe0',
    petalDeep: '#2448a8',
    bud: '#d5e2ff',
    glow: 'rgba(61, 111, 224, 0.55)',
  },
  purple: {
    name: '紫',
    petal: '#9b6cf0',
    petalDeep: '#6d3fc4',
    bud: '#eadcff',
    glow: 'rgba(155, 108, 240, 0.55)',
  },
}

export function randomColor(rng: () => number = Math.random): ColorId {
  const index = Math.floor(rng() * COLOR_IDS.length)
  return COLOR_IDS[index] ?? 'red'
}
