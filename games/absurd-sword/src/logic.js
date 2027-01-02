export const SAVE_KEY = 'absurd-sword-save-v1'

export const STAGES = [
  { id: 'farm', name: '农场', boss: '大稻草人', icon: '🌾', shapes: ['hay', 'round'], hp: 10, target: 100, accent: '#f0b83a' },
  { id: 'orchard', name: '果园', boss: '老树', icon: '🍎', shapes: ['round', 'round', 'bush'], hp: 16, target: 145, accent: '#e85a6a' },
  { id: 'forest', name: '树林', boss: '巨松', icon: '🌲', shapes: ['pine', 'round'], hp: 25, target: 195, accent: '#3f9d74' },
  { id: 'market', name: '集市', boss: '风车', icon: '🏪', shapes: ['crate', 'pine', 'round'], hp: 36, target: 250, accent: '#d78a45' },
  { id: 'village', name: '村庄', boss: '教堂', icon: '🏘️', shapes: ['house', 'round'], hp: 50, target: 310, accent: '#8e7cf0' },
  { id: 'camp', name: '木寨', boss: '瞭望塔', icon: '🗼', shapes: ['tower', 'pine'], hp: 68, target: 370, accent: '#b97a4c' },
  { id: 'town', name: '城镇', boss: '大教堂', icon: '⛪', shapes: ['house', 'tower'], hp: 90, target: 440, accent: '#6a8ff0' },
  { id: 'castle', name: '城堡', boss: '城门楼', icon: '🏰', shapes: ['gate', 'pine'], hp: 118, target: 510, accent: '#8e93b8' },
  { id: 'endless', name: '无限', boss: '无尽首领', icon: '⭐', shapes: ['star', 'round'], hp: 152, target: 660, accent: '#f4c53b' },
]

export const BRANCHES = [
  { name: '剑刃', color: '#ef5d4f', icon: '⚔️' },
  { name: '巨剑', color: '#4d8df0', icon: '🌀' },
  { name: '疾行', color: '#3fb86e', icon: '👢' },
  { name: '财富', color: '#f0b62a', icon: '💰' },
  { name: '星运', color: '#9b6cf3', icon: '⭐' },
  { name: '守护', color: '#2fb8ad', icon: '🛡️' },
]

// 两侧物品改为循环刷新后资源产出明显提高（前期约 8 倍、后期约 4 倍），
// 技能消耗按新产出重新平衡：低层技能按前期产出上调，高层技能按后期产出上调，成长节奏接近原来
const COIN_BASE = [240, 385, 600, 850, 1305, 1920]
const COIN_GROWTH = 1.7
const STAR_COST_SCALE = 7
const GEM_COST_SCALE = 7

function makeSkill(branch, tier, name, icon, max, per, effectText) {
  return {
    id: `b${branch}t${tier}`,
    branch,
    tier,
    name,
    icon,
    max,
    per,
    effectText,
    color: BRANCHES[branch].color,
  }
}

export const SKILLS = [
  // 0 剑刃
  makeSkill(0, 1, '剑刃加长', '⚔️', 8, { swordLen: 26 }, '剑长 +2.6 米'),
  makeSkill(0, 2, '锋利剑刃', '🗡️', 6, { damage: 3 }, '伤害 +3'),
  makeSkill(0, 3, '疾风剑旋', '🌀', 6, { rot: 0.09 }, '旋转速度 +9%'),
  makeSkill(0, 4, '长驱直入', '📏', 5, { swordLen: 44, damage: 2 }, '剑长 +4.4 米、伤害 +2'),
  makeSkill(0, 5, '剑刃风暴', '🌪️', 5, { rot: 0.12, damage: 3 }, '旋转速度 +12%、伤害 +3'),
  makeSkill(0, 6, '离谱之刃', '💥', 4, { swordLen: 85, damage: 6 }, '剑长 +8.5 米、伤害 +6'),
  // 1 巨剑
  makeSkill(1, 1, '蓄能加速', '⚡', 5, { energy: 0.15 }, '蓄能速度 +15%'),
  makeSkill(1, 2, '巨剑横扫', '🌀', 1, {}, '解锁：蓄满能量后按鼠标右键，巨剑回旋横扫'),
  makeSkill(1, 3, '横扫威力', '💢', 5, { sweepDmg: 0.35 }, '巨剑横扫伤害 +35%'),
  makeSkill(1, 4, '横扫范围', '🌐', 5, { sweepRange: 0.18 }, '巨剑横扫范围 +18%'),
  makeSkill(1, 5, '疾速充能', '🔋', 5, { energy: 0.18 }, '蓄能速度 +18%'),
  makeSkill(1, 6, '万剑归宗', '🌟', 4, { sweepDmg: 0.6, energy: 0.1 }, '巨剑横扫伤害 +60%、蓄能 +10%'),
  // 2 疾行
  makeSkill(2, 1, '轻快步伐', '👣', 6, { move: 0.06 }, '前进速度 +6%'),
  makeSkill(2, 2, '强健体魄', '❤️', 6, { staminaMax: 22 }, '体力上限 +22'),
  makeSkill(2, 3, '耐力恢复', '🌿', 5, { staminaPerChop: 1 }, '每次砍伐回复体力 +1'),
  makeSkill(2, 4, '路障克星', '🔨', 5, { obstacle: 0.35 }, '对路障伤害 +35%'),
  makeSkill(2, 5, '长途跋涉', '🎒', 5, { drain: 0.1 }, '体力消耗 -10%'),
  makeSkill(2, 6, '永动之靴', '👟', 4, { move: 0.1, drain: 0.12 }, '前进速度 +10%、体力消耗 -12%'),
  // 3 财富
  makeSkill(3, 1, '金币增值', '💰', 8, { coinValue: 1 }, '每枚金币价值 +1'),
  makeSkill(3, 2, '幸运星', '🌟', 4, { starDropLevel: 1 }, '解锁星星掉落，每级提升掉落率'),
  makeSkill(3, 3, '宝石猎手', '💎', 4, { gemDropLevel: 1 }, '解锁宝石掉落，每级提升掉落率'),
  makeSkill(3, 4, '磁力拾取', '🧲', 5, { pickupRadius: 24 }, '拾取范围 +24'),
  makeSkill(3, 5, '财宝共鸣', '🔔', 5, { drop: 0.3 }, '星星与宝石掉落率 +30%'),
  makeSkill(3, 6, '黄金时代', '👑', 4, { coinValue: 3 }, '每枚金币价值 +3'),
  // 4 星运
  makeSkill(4, 1, '星之价值', '⭐', 5, { starValue: 1 }, '每颗星星价值 +1'),
  makeSkill(4, 2, '宝石价值', '💠', 4, { gemValue: 1 }, '每颗宝石价值 +1'),
  makeSkill(4, 3, '暴击剑意', '🎯', 6, { critChance: 0.04 }, '暴击率 +4%'),
  makeSkill(4, 4, '星辉吸引', '✨', 4, { specialRadius: 25 }, '星星与宝石拾取范围 +25'),
  makeSkill(4, 5, '经验学者', '📖', 5, { xp: 0.1 }, '经验获取 +10%'),
  makeSkill(4, 6, '天降横财', '🎁', 4, { starValue: 2, gemValue: 1 }, '每颗星星价值 +2、每颗宝石价值 +1'),
  // 5 守护
  makeSkill(5, 1, '坚韧体魄', '❤️', 6, { staminaMax: 20 }, '体力上限 +20'),
  makeSkill(5, 2, '拾荒者', '✋', 5, { pickupRadius: 30 }, '拾取范围 +30'),
  makeSkill(5, 3, '稳步前行', '🍃', 5, { drain: 0.08 }, '体力消耗 -8%'),
  makeSkill(5, 4, '荆棘剑甲', '🌵', 5, { damage: 4 }, '伤害 +4'),
  makeSkill(5, 5, '剑心通明', '👁️', 5, { rot: 0.08, damage: 3 }, '旋转速度 +8%、伤害 +3'),
  makeSkill(5, 6, '不朽意志', '🔥', 4, { staminaMax: 50, drain: 0.12 }, '体力上限 +50、体力消耗 -12%'),
]

export const SKILL_MAP = Object.fromEntries(SKILLS.map((skill) => [skill.id, skill]))

export function createAccount() {
  return {
    v: 1,
    started: false,
    coins: 0,
    stars: 0,
    gems: 0,
    xp: 0,
    skills: {},
    currentStage: 0,
    stageBest: {},
    totalChopped: 0,
    runs: 0,
    rebirths: 0,
    settings: { sfx: true, relaxed: false },
  }
}

function toInt(value, fallback = 0) {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) ? Math.max(0, n) : fallback
}

export function unlockedStageCount(account) {
  const best = account?.stageBest || {}
  let count = 1
  for (let i = 0; i < STAGES.length - 1; i++) {
    if ((best[i] || 0) >= 100) count = i + 2
    else break
  }
  return Math.min(count, STAGES.length)
}

export function isStageUnlocked(account, index) {
  return index >= 0 && index < unlockedStageCount(account)
}

export function sanitizeAccount(raw) {
  const base = createAccount()
  if (!raw || typeof raw !== 'object') return base
  const account = {
    ...base,
    started: Boolean(raw.started),
    coins: toInt(raw.coins),
    stars: toInt(raw.stars),
    gems: toInt(raw.gems),
    xp: toInt(raw.xp),
    skills: {},
    stageBest: {},
    totalChopped: toInt(raw.totalChopped),
    runs: toInt(raw.runs),
    rebirths: toInt(raw.rebirths),
    settings: {
      sfx: raw.settings?.sfx !== false,
      relaxed: Boolean(raw.settings?.relaxed),
    },
  }
  if (raw.skills && typeof raw.skills === 'object') {
    for (const skill of SKILLS) {
      const lv = Math.min(skill.max, toInt(raw.skills[skill.id], 0))
      if (lv > 0) account.skills[skill.id] = lv
    }
  }
  if (raw.stageBest && typeof raw.stageBest === 'object') {
    for (let i = 0; i < STAGES.length; i++) {
      const value = Number(raw.stageBest[i])
      if (Number.isFinite(value) && value > 0) {
        account.stageBest[i] = Math.min(100, Math.max(0, value))
      }
    }
  }
  const unlocked = unlockedStageCount(account)
  account.currentStage = Math.min(toInt(raw.currentStage), unlocked - 1)
  return account
}

export function loadAccount(storage) {
  try {
    const store = storage || globalThis.localStorage
    const text = store?.getItem(SAVE_KEY)
    if (!text) return createAccount()
    return sanitizeAccount(JSON.parse(text))
  } catch {
    return createAccount()
  }
}

export function saveAccount(account, storage) {
  try {
    const store = storage || globalThis.localStorage
    store?.setItem(SAVE_KEY, JSON.stringify(account))
  } catch {
    /* 忽略存档失败 */
  }
}

export function skillCost(skill, level) {
  const lv = Math.max(0, level)
  const coins = Math.round(COIN_BASE[skill.tier - 1] * Math.pow(COIN_GROWTH, lv))
  const stars = skill.tier >= 4 ? Math.ceil((skill.tier - 3) * (1 + lv * 0.75) * STAR_COST_SCALE) : 0
  const gems = skill.tier >= 5 ? Math.ceil((skill.tier - 4 + Math.floor(lv / 2) + (lv >= 3 ? 1 : 0)) * GEM_COST_SCALE) : 0
  return { coins, stars, gems }
}

export function skillParent(skill) {
  if (skill.tier <= 1) return null
  return SKILL_MAP[`b${skill.branch}t${skill.tier - 1}`]
}

export function canUpgrade(account, skillId) {
  const skill = SKILL_MAP[skillId]
  if (!skill) return { ok: false, reason: '未知技能' }
  const level = account.skills[skillId] || 0
  if (level >= skill.max) return { ok: false, reason: '已满级', skill, level }
  const parent = skillParent(skill)
  if (parent && (account.skills[parent.id] || 0) < 1) {
    return { ok: false, reason: `需先学会「${parent.name}」`, skill, level }
  }
  const cost = skillCost(skill, level)
  const lack = []
  if (account.coins < cost.coins) lack.push('金币')
  if (account.stars < cost.stars) lack.push('星星')
  if (account.gems < cost.gems) lack.push('宝石')
  if (lack.length) return { ok: false, reason: `${lack.join('、')}不足`, skill, level, cost }
  return { ok: true, cost, skill, level }
}

export function upgradeSkill(account, skillId) {
  const check = canUpgrade(account, skillId)
  if (!check.ok) return { ok: false, reason: check.reason, account }
  const { cost, skill, level } = check
  return {
    ok: true,
    cost,
    skill,
    account: {
      ...account,
      coins: account.coins - cost.coins,
      stars: account.stars - cost.stars,
      gems: account.gems - cost.gems,
      skills: { ...account.skills, [skillId]: level + 1 },
    },
  }
}

export function quickUpgrade(account) {
  let current = account
  let count = 0
  let lastSkill = null
  // 持续强化，直到剩余资源不够升级任意技能
  for (let guard = 0; guard < 10000; guard++) {
    const options = []
    for (const skill of SKILLS) {
      const check = canUpgrade(current, skill.id)
      if (check.ok) options.push({ skill, cost: check.cost })
    }
    if (!options.length) break
    options.sort((a, b) => a.cost.coins - b.cost.coins || a.skill.tier - b.skill.tier || a.skill.id.localeCompare(b.skill.id))
    const result = upgradeSkill(current, options[0].skill.id)
    if (!result.ok) break
    current = result.account
    lastSkill = options[0].skill
    count += 1
  }
  if (!count) return { ok: false, account }
  return { ok: true, account: current, skill: lastSkill, count }
}

export function recordProgress(account, stageIndex, percent) {
  const clamped = Math.min(100, Math.max(0, Number(percent) || 0))
  const prevBest = account.stageBest[stageIndex] || 0
  const nextBest = clamped >= 100 ? 100 : Math.max(prevBest, clamped)
  const before = unlockedStageCount(account)
  const stageBest = { ...account.stageBest }
  if (nextBest > 0) stageBest[stageIndex] = nextBest
  const temp = { ...account, stageBest }
  const after = unlockedStageCount(temp)
  const newlyUnlocked = after > before
  let currentStage = account.currentStage
  let unlockedStage = -1
  if (newlyUnlocked) {
    unlockedStage = Math.min(after - 1, STAGES.length - 1)
    currentStage = unlockedStage
  }
  return {
    account: { ...temp, currentStage },
    newlyUnlocked,
    unlockedStage,
    cleared: clamped >= 100,
    best: nextBest,
  }
}

export function rebirth(account) {
  const fresh = createAccount()
  return {
    ...fresh,
    started: true,
    rebirths: toInt(account?.rebirths) + 1,
    settings: { ...fresh.settings, ...account?.settings },
  }
}

export function aggregateStats(account) {
  const skills = account?.skills || {}
  const add = {
    swordLen: 0,
    damage: 0,
    staminaMax: 0,
    staminaPerChop: 0,
    coinValue: 0,
    starValue: 0,
    gemValue: 0,
    pickupRadius: 0,
    specialRadius: 0,
    critChance: 0,
    starDropLevel: 0,
    gemDropLevel: 0,
  }
  const pct = {
    rot: 0,
    move: 0,
    drain: 0,
    obstacle: 0,
    drop: 0,
    xp: 0,
    energy: 0,
    sweepDmg: 0,
    sweepRange: 0,
  }
  for (const skill of SKILLS) {
    const lv = Math.min(skill.max, toInt(skills[skill.id], 0))
    if (!lv) continue
    for (const [key, value] of Object.entries(skill.per)) {
      if (key in add) add[key] += value * lv
      else if (key in pct) pct[key] += value * lv
    }
  }
  const starChance = add.starDropLevel > 0 ? 0.035 * add.starDropLevel * (1 + pct.drop) : 0
  const gemChance = add.gemDropLevel > 0 ? 0.011 * add.gemDropLevel * (1 + pct.drop) : 0
  return {
    swordLen: 180 + add.swordLen,
    damage: 14 + add.damage,
    rotSpeed: 2.6 * (1 + pct.rot),
    moveSpeed: 56 * (1 + pct.move),
    staminaMax: 100 + add.staminaMax,
    staminaDrain: 2.4 * Math.max(0.25, 1 - pct.drain),
    staminaPerChop: 2 + add.staminaPerChop,
    obstacleMult: 1 + pct.obstacle,
    coinValue: 1 + add.coinValue,
    starValue: 1 + add.starValue,
    gemValue: 1 + add.gemValue,
    pickupRadius: 94 + add.pickupRadius,
    specialRadius: add.specialRadius,
    critChance: Math.min(0.75, add.critChance),
    xpMult: 1 + pct.xp,
    starChance,
    gemChance,
    starDropLevel: add.starDropLevel,
    gemDropLevel: add.gemDropLevel,
    sweepUnlocked: (skills.b1t2 || 0) > 0,
    sweepDmgMult: 1 + pct.sweepDmg,
    sweepRangeMult: 1 + pct.sweepRange,
    energyMult: 1 + pct.energy,
  }
}

export function levelInfo(xp) {
  const value = Math.max(0, toInt(xp))
  return { level: 1 + Math.floor(value / 100), percent: value % 100 }
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function stageStatusText(account, index) {
  const unlocked = isStageUnlocked(account, index)
  if (!unlocked) return '还没解锁'
  const best = account.stageBest[index] || 0
  if (best >= 100) return '已通关'
  return `最远 ${Math.floor(best)}%`
}

export function isNewStagePending(account) {
  const unlocked = unlockedStageCount(account)
  const current = account?.currentStage || 0
  return current === unlocked - 1 && (account?.stageBest?.[current] || 0) === 0
}

export function stageProgress(account, index) {
  return Math.min(100, Math.max(0, Math.floor(account?.stageBest?.[index] || 0)))
}

export function formatEffect(per, skill) {
  if (skill?.id === 'b1t2') return '蓄满能量后按鼠标右键，释放巨剑回旋横扫'
  const labels = {
    swordLen: ['剑长', 'm', 1 / 26],
    damage: ['伤害', ''],
    rot: ['旋转速度', '%', 100],
    energy: ['蓄能速度', '%', 100],
    sweepDmg: ['横扫伤害', '%', 100],
    sweepRange: ['横扫范围', '%', 100],
    move: ['前进速度', '%', 100],
    staminaMax: ['体力上限', ''],
    staminaPerChop: ['砍伐回体', ''],
    obstacle: ['路障伤害', '%', 100],
    drain: ['体力消耗降低', '%', 100],
    coinValue: ['金币价值', ''],
    starDropLevel: ['星星掉落率', '%', 3.5],
    gemDropLevel: ['宝石掉落率', '%', 1.1],
    pickupRadius: ['拾取范围', ''],
    drop: ['星宝掉落率', '%', 100],
    starValue: ['星星价值', ''],
    gemValue: ['宝石价值', ''],
    critChance: ['暴击率', '%', 100],
    specialRadius: ['星宝拾取范围', ''],
    xp: ['经验获取', '%', 100],
  }
  return Object.entries(per || {})
    .map(([key, value]) => {
      const info = labels[key]
      if (!info) return ''
      const amount = value * (info[2] ?? 1)
      const shown = Math.abs(amount) < 1 ? amount.toFixed(1) : Math.round(amount * 10) / 10
      const sign = amount >= 0 ? '+' : ''
      return `${info[0]} ${sign}${shown}${info[1]}`
    })
    .filter(Boolean)
    .join('、')
}

export const BRANCH_ANGLES = [-90, -30, 30, 90, 150, 210]

export const ELITE_FRACTIONS = [0.24, 0.46, 0.68, 0.87]
export const ELITE_STOP_GAP = 125
export const BOSS_STOP_GAP = 135

export function stageBlockers(stage) {
  const bossDist = stage.target * 26
  const baseHp = stage.hp * 32
  const list = ELITE_FRACTIONS.map((fraction, index) => ({
    kind: 'elite',
    index,
    y: bossDist * fraction,
    hp: Math.round(baseHp * (1 + index * 0.14)),
    maxHp: Math.round(baseHp * (1 + index * 0.14)),
  }))
  const bossHp = Math.round(stage.hp * 68)
  list.push({ kind: 'boss', index: 4, y: bossDist, hp: bossHp, maxHp: bossHp })
  return list
}

