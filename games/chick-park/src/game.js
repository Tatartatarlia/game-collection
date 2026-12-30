export const SAVE_KEY = 'chick-park-save-v1'
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000

export const MAGNET_TIERS = [
  { id: 0, name: '普通磁铁', cost: 0, suction: 2.5, doubleChance: 0.01, range: 0.3, cap: 5 },
  { id: 1, name: '冰箱贴磁铁', cost: 180, suction: 3.2, doubleChance: 0.02, range: 0.42, cap: 9 },
  { id: 2, name: '强力磁铁', cost: 760, suction: 4.1, doubleChance: 0.035, range: 0.55, cap: 13 },
  { id: 3, name: '乐园磁铁', cost: 2600, suction: 5.2, doubleChance: 0.05, range: 0.7, cap: 17 },
  { id: 4, name: '超级磁铁', cost: 8200, suction: 6.6, doubleChance: 0.08, range: 0.88, cap: 21 },
  { id: 5, name: '电磁铁', cost: 24000, suction: 8.1, doubleChance: 0.1, range: 1.05, cap: 26 },
  { id: 6, name: '星羽磁铁', cost: 68000, suction: 9.8, doubleChance: 0.12, range: 1.22, cap: 31 },
  { id: 7, name: '乐园心磁铁', cost: 180000, suction: 11.6, doubleChance: 0.15, range: 1.4, cap: 36 },
]

export const UPGRADES = {
  suction: { id: 'suction', name: '磁铁吸力', step: 0.3, baseCost: 20, growth: 1.42 },
  double: { id: 'double', name: '双倍概率', step: 0.008, baseCost: 25, growth: 1.46 },
  range: { id: 'range', name: '吸引范围', step: 0.3, baseCost: 22, growth: 1.44 },
}

export const CHICKS = {
  normal: { id: 'normal', name: '普通小黄鸡', feathers: 3, speed: 1, unlock: 0, text: '滑下去时掉落 3 根羽毛。' },
  chubby: { id: 'chubby', name: '胖嘟嘟小鸡', feathers: 5, speed: 0.92, unlock: 180, text: '掉落 5 根羽毛，而不是 3 根！' },
  speedy: { id: 'speedy', name: '飞毛小鸡', feathers: 4, speed: 1.35, unlock: 600, text: '滑得更快，掉落 4 根羽毛。' },
  gold: { id: 'gold', name: '金羽小鸡', feathers: 8, speed: 1, unlock: 1800, text: '掉落 8 根金色羽毛。' },
  sleepy: { id: 'sleepy', name: '瞌睡小鸡', feathers: 6, speed: 0.8, unlock: 4500, text: '慢慢滑，一次掉落 6 根羽毛。' },
  rainbow: { id: 'rainbow', name: '彩羽小鸡', feathers: 10, speed: 1.1, unlock: 12000, text: '掉落 10 根彩色羽毛。' },
  crown: { id: 'crown', name: '皇冠小鸡', feathers: 16, speed: 1.05, unlock: 30000, text: '乐园明星，一次掉落 16 根羽毛。' },
}

export const TALENTS = {
  recycle: { id: 'recycle', name: '羽毛回收', max: 8, baseCost: 80, growth: 1.7, text: '每级让所有羽毛收益提高 8%。' },
  flock: { id: 'flock', name: '小鸡成群', max: 6, baseCost: 140, growth: 1.75, text: '每级让沙地上多出现 4 只小鸡。' },
  train: { id: 'train', name: '小鸡上车', max: 5, baseCost: 220, growth: 1.8, text: '解锁小火车，之后每级都会让它跑得更快。' },
  slide: { id: 'slide', name: '滑梯加速', max: 6, baseCost: 260, growth: 1.72, text: '每级让滑梯速度提高 10%。' },
  offline: { id: 'offline', name: '午睡收益', max: 5, baseCost: 320, growth: 1.78, text: '每级提高离线收集效率。' },
}

export function createState(now = Date.now()) {
  return {
    feathers: 0,
    totalFeathers: 0,
    magnetTier: 0,
    upgrades: { suction: 0, double: 0, range: 0 },
    unlockedChicks: ['normal'],
    talents: { recycle: 0, flock: 0, train: 0, slide: 0, offline: 0 },
    lastSeen: now,
    message: '拖动磁铁，把附近的小黄鸡吸上滑梯。',
  }
}

export function talentLevel(state, id) {
  const value = state.talents?.[id]
  if (value === true) return 1
  return Math.max(0, Number(value) || 0)
}

export function upgradeCap(state) {
  return (MAGNET_TIERS[state.magnetTier] || MAGNET_TIERS[0]).cap
}

export function magnetStats(state) {
  const tier = MAGNET_TIERS[state.magnetTier] || MAGNET_TIERS[0]
  return {
    suction: round1(tier.suction + state.upgrades.suction * UPGRADES.suction.step),
    doubleChance: Math.min(0.65, tier.doubleChance + state.upgrades.double * UPGRADES.double.step),
    range: round1(tier.range + state.upgrades.range * UPGRADES.range.step),
  }
}

export function upgradeCost(state, key) {
  const upgrade = UPGRADES[key]
  if (!upgrade) return Infinity
  return Math.round(upgrade.baseCost * upgrade.growth ** state.upgrades[key])
}

export function nextMagnet(state) {
  return MAGNET_TIERS[state.magnetTier + 1] || null
}

export function fieldChickCount(state) {
  return 12 + talentLevel(state, 'flock') * 4 + state.unlockedChicks.length * 2
}

export function featherGain(state, chickId, rng = Math.random) {
  const chick = CHICKS[chickId] || CHICKS.normal
  const stats = magnetStats(state)
  const doubled = rng() < stats.doubleChance
  const talent = 1 + talentLevel(state, 'recycle') * 0.08
  return Math.max(1, Math.round(chick.feathers * (doubled ? 2 : 1) * talent))
}

export function slideMultiplier(state) {
  return 1 + talentLevel(state, 'slide') * 0.1
}

export function trainSpeed(state) {
  const level = talentLevel(state, 'train')
  return level ? 0.1 + level * 0.03 : 0
}

export function addFeathers(state, amount) {
  const gained = Math.max(0, Math.round(amount))
  return {
    ...state,
    feathers: state.feathers + gained,
    totalFeathers: state.totalFeathers + gained,
  }
}

export function buyUpgrade(state, key) {
  if (!UPGRADES[key]) return { state, ok: false, message: '没有这个升级。' }
  if (state.upgrades[key] >= upgradeCap(state)) {
    return { state, ok: false, message: '这一阶已经升满，先升级磁铁。' }
  }
  const cost = upgradeCost(state, key)
  if (state.feathers < cost) return { state, ok: false, message: '羽毛不足。' }
  return {
    ok: true,
    message: `${UPGRADES[key].name}提升了。`,
    state: {
      ...state,
      feathers: state.feathers - cost,
      upgrades: { ...state.upgrades, [key]: state.upgrades[key] + 1 },
      message: `${UPGRADES[key].name}提升了。`,
    },
  }
}

export function buyMagnetTier(state) {
  const next = nextMagnet(state)
  if (!next) return { state, ok: false, message: '磁铁已经升到最高阶。' }
  if (state.feathers < next.cost) return { state, ok: false, message: '羽毛不足。' }
  return {
    ok: true,
    message: `磁铁升级为${next.name}，属性上限提高了。`,
    state: {
      ...state,
      feathers: state.feathers - next.cost,
      magnetTier: next.id,
      message: `磁铁升级为${next.name}，属性上限提高了。`,
    },
  }
}

export function unlockReadyChicks(state) {
  const unlocked = [...state.unlockedChicks]
  const newly = []
  for (const chick of Object.values(CHICKS)) {
    if (!unlocked.includes(chick.id) && state.totalFeathers >= chick.unlock) {
      unlocked.push(chick.id)
      newly.push(chick)
    }
  }
  if (!newly.length) return { state, newly }
  return {
    newly,
    state: {
      ...state,
      unlockedChicks: unlocked,
      message: `新小鸡解锁：${newly.map((item) => item.name).join('、')}。`,
    },
  }
}

export function talentCost(state, id) {
  const talent = TALENTS[id]
  if (!talent) return Infinity
  return Math.round(talent.baseCost * talent.growth ** talentLevel(state, id))
}

export function buyTalent(state, id) {
  const talent = TALENTS[id]
  if (!talent) return { state, ok: false, message: '没有这个天赋。' }
  const level = talentLevel(state, id)
  if (level >= talent.max) return { state, ok: false, message: '这个天赋已经升满。' }
  const cost = talentCost(state, id)
  if (state.feathers < cost) return { state, ok: false, message: '羽毛不足。' }
  const nextLevel = level + 1
  return {
    ok: true,
    message: `${talent.name}升到 ${nextLevel} 级。`,
    state: {
      ...state,
      feathers: state.feathers - cost,
      talents: { ...state.talents, [id]: nextLevel },
      message: `${talent.name}升到 ${nextLevel} 级。`,
    },
  }
}

export function offlineGain(state, now = Date.now()) {
  const elapsed = Math.max(0, Math.min(OFFLINE_CAP_MS, now - (state.lastSeen || now)))
  if (elapsed < 15000) return { state: { ...state, lastSeen: now }, gained: 0, elapsed }
  const stats = magnetStats(state)
  const chicks = fieldChickCount(state)
  const rate = chicks * (0.28 + stats.suction * 0.06) * (0.18 + talentLevel(state, 'offline') * 0.08)
  const gained = Math.floor((elapsed / 1000) * rate)
  return {
    gained,
    elapsed,
    state: addFeathers({ ...state, lastSeen: now }, gained),
  }
}

export function serialize(state) {
  return JSON.stringify({ version: 1, state: { ...state, lastSeen: Date.now() } })
}

export function deserialize(raw) {
  const data = JSON.parse(raw)
  if (!data || data.version !== 1 || !data.state) return null
  const base = createState()
  const talents = { ...base.talents }
  for (const id of Object.keys(TALENTS)) {
    talents[id] = talentLevel({ talents: data.state.talents || {} }, id)
  }
  const cap = upgradeCap({ magnetTier: data.state.magnetTier || 0 })
  const upgrades = { ...base.upgrades, ...(data.state.upgrades || {}) }
  for (const key of Object.keys(UPGRADES)) {
    upgrades[key] = Math.min(cap, Math.max(0, upgrades[key] || 0))
  }
  return {
    ...base,
    ...data.state,
    upgrades,
    talents,
    unlockedChicks: data.state.unlockedChicks?.length ? data.state.unlockedChicks : ['normal'],
  }
}

function round1(value) {
  return Math.round(value * 10) / 10
}
