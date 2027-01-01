export const SAVE_KEY = 'blind-box-save-v1'
export const INITIAL_COINS = 10000
export const BOX_PRICE = 100
export const WORK_REWARD = 3000
export const SELL_RATIO = 0.7
export const MAX_HISTORY = 200
export const ALLOWED_DRAW_COUNTS = [1, 10]

// 五档甜点物品，weight 之和为 100；每档内物品等概率抽取
export const TIERS = [
  {
    id: 'common',
    name: '普通',
    weight: 55,
    items: [
      { id: 'macaron', name: '马卡龙', icon: '🍬', price: 30 },
      { id: 'donut', name: '甜甜圈', icon: '🍩', price: 32 },
      { id: 'cookie', name: '曲奇饼干', icon: '🍪', price: 35 },
      { id: 'cupcake', name: '纸杯蛋糕', icon: '🧁', price: 38 },
      { id: 'puff', name: '奶油泡芙', icon: '🍮', price: 40 },
    ],
  },
  {
    id: 'rare',
    name: '稀有',
    weight: 28,
    items: [
      { id: 'daifuku', name: '草莓大福', icon: '🍓', price: 85 },
      { id: 'tiramisu', name: '提拉米苏', icon: '🍰', price: 95 },
      { id: 'pancake', name: '芒果班戟', icon: '🥭', price: 105 },
      { id: 'matcha', name: '抹茶千层', icon: '🍵', price: 110 },
      { id: 'caramel', name: '焦糖布丁', icon: '🍯', price: 115 },
    ],
  },
  {
    id: 'epic',
    name: '史诗',
    weight: 12,
    items: [
      { id: 'blackforest', name: '黑森林蛋糕', icon: '🎂', price: 220 },
      { id: 'mousse', name: '芒果慕斯', icon: '🍧', price: 240 },
      { id: 'durian', name: '榴莲千层', icon: '🍈', price: 260 },
      { id: 'opera', name: '歌剧院蛋糕', icon: '🍫', price: 280 },
      { id: 'pistachio', name: '开心果泡芙塔', icon: '🥜', price: 300 },
    ],
  },
  {
    id: 'legendary',
    name: '传说',
    weight: 4.5,
    items: [
      { id: 'goldcake', name: '金箔巧克力蛋糕', icon: '🍫', price: 800 },
      { id: 'tower', name: '奢华草莓塔', icon: '🍓', price: 850 },
      { id: 'starcake', name: '星空镜面蛋糕', icon: '🌌', price: 900 },
      { id: 'goldmacaron', name: '黄金马卡龙塔', icon: '👑', price: 950 },
      { id: 'velvet', name: '红丝绒城堡', icon: '🏰', price: 1000 },
    ],
  },
  {
    id: 'hidden',
    name: '隐藏',
    weight: 0.5,
    items: [
      { id: 'unicorn', name: '彩虹独角兽蛋糕', icon: '🦄', price: 2500 },
      { id: 'diamond', name: '钻石糖霜皇冠', icon: '💎', price: 3000 },
      { id: 'carousel', name: '甜品王国旋转木马', icon: '🎠', price: 3500 },
    ],
  },
]

export const TIER_MAP = Object.fromEntries(TIERS.map((tier) => [tier.id, tier]))

export const ITEMS = TIERS.flatMap((tier) =>
  tier.items.map((item) => ({ ...item, tier: tier.id, tierName: tier.name, weight: tier.weight })),
)

export const ITEM_MAP = Object.fromEntries(ITEMS.map((item) => [item.id, item]))

const TOTAL_WEIGHT = TIERS.reduce((sum, tier) => sum + tier.weight, 0)

function pairKey(tierId, itemId) {
  return `${tierId}:${itemId}`
}

// 带档位前缀的物品键，避免不同档位物品 id 冲突
export const ITEM_BY_KEY = Object.fromEntries(ITEMS.map((item) => [pairKey(item.tier, item.id), item]))

export function itemKey(item) {
  return pairKey(item.tier, item.id)
}

export function sellPriceOf(price) {
  return Math.max(0, Math.round(price * SELL_RATIO))
}

export function sellPrice(item) {
  return sellPriceOf(item.price)
}

// 单盒期望回收价（用于平衡校验）
export function expectedSellValue() {
  let total = 0
  for (const tier of TIERS) {
    const tierChance = tier.weight / TOTAL_WEIGHT
    const avg = tier.items.reduce((sum, item) => sum + sellPrice(item), 0) / tier.items.length
    total += tierChance * avg
  }
  return total
}

export function createInitialAccount() {
  return {
    v: 1,
    coins: INITIAL_COINS,
    totalSpent: 0,
    totalIncome: 0,
    totalDraws: 0,
    bag: {},
    history: [],
  }
}

function nonNegInt(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.max(0, Math.floor(n))
}

export function sanitizeAccount(raw) {
  if (!raw || typeof raw !== 'object') return createInitialAccount()
  const base = createInitialAccount()
  const clean = {
    v: 1,
    coins: nonNegInt(raw.coins, base.coins),
    totalSpent: nonNegInt(raw.totalSpent),
    totalIncome: nonNegInt(raw.totalIncome),
    totalDraws: nonNegInt(raw.totalDraws),
    bag: {},
    history: [],
  }
  if (raw.bag && typeof raw.bag === 'object') {
    for (const [key, count] of Object.entries(raw.bag)) {
      if (!ITEM_BY_KEY[key]) continue
      const qty = nonNegInt(count)
      if (qty > 0) clean.bag[key] = Math.min(qty, 1_000_000)
    }
  }
  if (Array.isArray(raw.history)) {
    clean.history = raw.history
      .filter((entry) => entry && typeof entry === 'object' && Array.isArray(entry.items))
      .map((entry, index) => {
        const items = entry.items
          .map((key) => (ITEM_BY_KEY[key] ? key : null))
          .filter(Boolean)
        return {
          id: String(entry.id || `h-${entry.time || index}`),
          time: Number.isFinite(Number(entry.time)) ? Number(entry.time) : Date.now(),
          count: Math.max(1, items.length),
          cost: nonNegInt(entry.cost),
          items,
        }
      })
      .filter((entry) => entry.items.length > 0)
      .slice(0, MAX_HISTORY)
  }
  return clean
}

export function loadAccount() {
  try {
    if (typeof localStorage === 'undefined') return createInitialAccount()
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return createInitialAccount()
    return sanitizeAccount(JSON.parse(raw))
  } catch {
    return createInitialAccount()
  }
}

export function saveAccount(account) {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.setItem(SAVE_KEY, JSON.stringify(account))
    return true
  } catch {
    return false
  }
}

export function workReward(account, amount = WORK_REWARD) {
  const gain = nonNegInt(amount)
  return { ...account, coins: account.coins + gain }
}

function rollTier(rng) {
  const r = Math.min(0.999999999, Math.max(0, Number(rng()) || 0))
  let acc = 0
  for (const tier of TIERS) {
    acc += tier.weight / TOTAL_WEIGHT
    if (r < acc) return tier
  }
  return TIERS[TIERS.length - 1]
}

function rollItem(tier, rng) {
  const r = Math.min(0.999999999, Math.max(0, Number(rng()) || 0))
  const index = Math.min(tier.items.length - 1, Math.floor(r * tier.items.length))
  const item = tier.items[index]
  return { ...item, tier: tier.id, tierName: tier.name }
}

export function drawBoxes(account, count, rng = Math.random, now = Date.now()) {
  const n = Number(count)
  if (!ALLOWED_DRAW_COUNTS.includes(n)) return { ok: false, reason: 'invalid', account }
  const cost = BOX_PRICE * n
  if (account.coins < cost) return { ok: false, reason: 'insufficient', account }
  const results = []
  const bag = { ...account.bag }
  for (let i = 0; i < n; i++) {
    const tier = rollTier(rng)
    const item = rollItem(tier, rng)
    results.push(item)
    const key = itemKey(item)
    bag[key] = (bag[key] || 0) + 1
  }
  const entry = {
    id: `h${now}-${account.totalDraws + n}-${account.history.length}`,
    time: now,
    count: n,
    cost,
    items: results.map(itemKey),
  }
  const next = {
    ...account,
    coins: account.coins - cost,
    totalSpent: account.totalSpent + cost,
    totalDraws: account.totalDraws + n,
    bag,
    history: [entry, ...account.history].slice(0, MAX_HISTORY),
  }
  return { ok: true, account: next, results, cost }
}

export function sellItem(account, key, count = 1) {
  const item = ITEM_BY_KEY[key]
  const have = account.bag[key] || 0
  const qty = Math.min(have, nonNegInt(count, 0))
  if (!item || qty <= 0) return { ok: false, account, sold: 0, income: 0 }
  const income = sellPrice(item) * qty
  const bag = { ...account.bag }
  if (bag[key] <= qty) delete bag[key]
  else bag[key] -= qty
  const next = {
    ...account,
    coins: account.coins + income,
    totalIncome: account.totalIncome + income,
    bag,
  }
  return { ok: true, account: next, sold: qty, income }
}

export function sellAll(account) {
  let income = 0
  let sold = 0
  for (const [key, qty] of Object.entries(account.bag)) {
    const item = ITEM_BY_KEY[key]
    if (!item || qty <= 0) continue
    income += sellPrice(item) * qty
    sold += qty
  }
  if (!sold) return { ok: false, account, sold: 0, income: 0 }
  const next = {
    ...account,
    coins: account.coins + income,
    totalIncome: account.totalIncome + income,
    bag: {},
  }
  return { ok: true, account: next, sold, income }
}

export function resetAccount() {
  return createInitialAccount()
}

export function bagList(account) {
  const rows = []
  for (const [key, qty] of Object.entries(account.bag)) {
    const item = ITEM_BY_KEY[key]
    if (!item || qty <= 0) continue
    rows.push({ key, item, count: qty, unitSell: sellPrice(item), subtotal: sellPrice(item) * qty })
  }
  rows.sort((a, b) => TIERS.findIndex((t) => t.id === b.item.tier) - TIERS.findIndex((t) => t.id === a.item.tier) || b.item.price - a.item.price)
  return rows
}

export function accountStats(account) {
  let bagValue = 0
  let itemCount = 0
  for (const [key, qty] of Object.entries(account.bag)) {
    const item = ITEM_BY_KEY[key]
    if (!item || qty <= 0) continue
    bagValue += sellPrice(item) * qty
    itemCount += qty
  }
  const profit = account.totalIncome + bagValue - account.totalSpent
  return { bagValue, itemCount, profit }
}

export function formatCoins(value) {
  const n = Math.round(Number(value) || 0)
  return n.toLocaleString('zh-CN')
}

export function formatSigned(value) {
  const n = Math.round(Number(value) || 0)
  if (n > 0) return `+${formatCoins(n)}`
  if (n < 0) return `-${formatCoins(Math.abs(n))}`
  return '0'
}

export function formatTime(time) {
  const d = new Date(time)
  if (Number.isNaN(d.getTime())) return '--:--'
  const pad = (v) => String(v).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
