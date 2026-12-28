import { COLOR_META } from '../game/colors'
import type { Flower } from '../game/types'

interface LotusProps {
  flower: Flower
  size?: number
  blooming?: boolean
  growing?: boolean
}

export function Lotus({ flower, size = 56, blooming = false, growing = false }: LotusProps) {
  const petal = COLOR_META[flower.petal]
  const bud = COLOR_META[flower.bud]
  const same = flower.petal === flower.bud

  return (
    <svg
      className={`lotus ${blooming ? 'is-blooming' : ''} ${growing ? 'is-growing' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 80 80"
      aria-hidden="true"
    >
      <ellipse cx="40" cy="62" rx="22" ry="6" fill="rgba(20, 70, 90, 0.18)" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <path
          key={`outer-${angle}`}
          d="M40 42 C30 34 31 16 40 8 C49 16 50 34 40 42 Z"
          fill={petal.petal}
          stroke={petal.petalDeep}
          strokeWidth="1.1"
          transform={`rotate(${angle} 40 42)`}
        />
      ))}
      {[22, 67, 112, 157, 202, 247, 292, 337].map((angle) => (
        <path
          key={`inner-${angle}`}
          d="M40 42 C33 36 34 22 40 16 C46 22 47 36 40 42 Z"
          fill={petal.petalDeep}
          opacity="0.9"
          transform={`rotate(${angle} 40 42)`}
        />
      ))}
      <circle cx="40" cy="42" r="10.5" fill={same ? '#fff6d8' : bud.petal} stroke="#fff" strokeWidth="1.6" />
      <circle cx="40" cy="42" r="5.2" fill={same ? petal.petalDeep : bud.petalDeep} />
      {!same && <circle cx="40" cy="42" r="13" fill="none" stroke="#ffffffdd" strokeWidth="1.5" />}
    </svg>
  )
}
