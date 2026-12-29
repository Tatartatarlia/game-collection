export const SAVE_KEY = 'dada-drink-save-v1'
export const SWEET_CAP = 99
export const REROLL_COST = 20
export const RULE_REROLL_COST = 40
export const SHOP_COST = 50

export const CARD_IDS = ['check', 'spice', 'double', 'push']

export const CARDS = {
  check: {
    id: 'check',
    name: '查杯',
    levels: [
      { req: 1, extra: 0, text: '翻开一杯，看清里面的甜度。' },
      { req: 13, extra: 0.3, text: '翻开一杯。30% 再翻开另一杯。' },
      { req: 25, extra: 0.6, text: '翻开一杯。60% 再翻开另一杯。' },
      { req: 37, extra: 0.9, text: '翻开一杯。90% 再翻开另一杯。' },
    ],
  },
  spice: {
    id: 'spice',
    name: '加料',
    levels: [
      { req: 10, mult: 2, text: '选一杯，甜度×2。可以留给达达利亚。' },
      { req: 22, mult: 3, text: '选一杯，甜度×3。可以留给达达利亚。' },
      { req: 34, mult: 4, text: '选一杯，甜度×4。可以留给达达利亚。' },
      { req: 46, mult: 5, text: '选一杯，甜度×5。可以留给达达利亚。' },
    ],
  },
  double: {
    id: 'double',
    name: '双份',
    levels: [
      { req: 2, half: 0, text: '自己喝两杯，剩下的一杯留给达达利亚。' },
      { req: 14, half: 0.1, text: '自己喝两杯。10% 这两杯的饱腹变化减半。' },
      { req: 26, half: 0.2, text: '自己喝两杯。20% 这两杯的饱腹变化减半。' },
      { req: 38, half: 0.3, text: '自己喝两杯。30% 这两杯的饱腹变化减半。' },
    ],
  },
  push: {
    id: 'push',
    name: '推腹',
    levels: [
      { req: 8, text: '本轮你喝下的甜度，全部转给达达利亚。' },
      { req: 18, text: '本轮你喝下的甜度转给达达利亚，他自己的上限再降 1。' },
      { req: 30, text: '本轮你喝下的甜度转给达达利亚，他自己的上限再降 2。' },
      { req: 42, text: '本轮你喝下的甜度转给达达利亚，他自己的上限再降 3。' },
    ],
  },
}

export const RULES = {
  double: {
    id: 'double',
    name: '浓度加倍',
    text: '本局之后，每杯甜度×2。',
    chapter: 1,
  },
  water: {
    id: 'water',
    name: '解腻水',
    text: '酒单里会出现甜度 -3 的解腻水。',
    chapter: 1,
  },
  rainbow: {
    id: 'rainbow',
    name: '彩虹果奶',
    text: '酒单里会出现甜度为 9 的彩虹果奶。',
    chapter: 1,
  },
  triple: {
    id: 'triple',
    name: '浓度三倍',
    text: '本局之后，每杯甜度×3。',
    chapter: 2,
  },
  party: {
    id: 'party',
    name: '果奶派对',
    text: '每轮都有一杯甜度为 9 的彩虹果奶。',
    chapter: 2,
  },
  mirror: {
    id: 'mirror',
    name: '镜像瓶',
    text: '达达利亚的饱腹值减半，并加入一瓶甜度等于该值的镜像瓶。',
    chapter: 2,
  },
}

const LEVEL_XP = [0, 20, 45, 75, 110, 150, 200, 260, 330, 410, 500, 600, 710, 830, 960, 1100, 1250, 1410, 1580, 1760]

export function clampLevel(level) {
  return Math.max(1, Math.min(20, level))
}

export function levelFromXp(xp) {
  let level = 1
  for (let i = 1; i < LEVEL_XP.length; i += 1) {
    if (xp >= LEVEL_XP[i]) level = i + 1
    else break
  }
  return clampLevel(level)
}

export function playerLimit(level, bonus = 0) {
  return 17 + clampLevel(level) + bonus
}

export function handLimit(level) {
  if (level >= 6) return 4
  if (level >= 2) return 3
  return 2
}

export function tartagliaLimit(chapter, duel) {
  const table = {
    1: [16, 20, 24],
    2: [28, 32, 36],
    3: [40, 46, 52],
  }
  return table[chapter][duel - 1]
}

export function cardInfo(id, level) {
  const card = CARDS[id]
  const rank = Math.max(1, Math.min(4, level)) - 1
  return { ...card, ...card.levels[rank], level: rank + 1, levelLabel: rank === 3 ? 'MAX' : `Lv.${rank + 1}` }
}

export function offerReward(drinks) {
  const sum = drinks.reduce((total, drink) => total + Math.max(0, drink.sweet), 0)
  const counts = {}
  for (const drink of drinks) counts[drink.sweet] = (counts[drink.sweet] || 0) + 1
  const values = Object.values(counts)
  const mult = values.some((count) => count >= 3) ? 2 : values.some((count) => count >= 2) ? 1.5 : 1
  return Math.floor(sum * mult)
}

export function pickWeighted(items, rng) {
  const total = items.reduce((sum, item) => sum + item.weight, 0)
  let roll = rng() * total
  for (const item of items) {
    roll -= item.weight
    if (roll <= 0) return item.value
  }
  return items[items.length - 1].value
}

function mildDrink(state, rng) {
  if (state.unlocked.water && rng() < 0.3) {
    return { kind: 'water', name: '解腻水', sweet: -3 }
  }
  return { kind: 'mild', name: '清茶', sweet: 1 }
}

function strongDrink(state, rng) {
  if (state.unlocked.rainbow && rng() < 0.5) {
    return { kind: 'rainbow', name: '彩虹果奶', sweet: 9 }
  }
  return { kind: 'strong', name: '奶茶', sweet: 5 }
}

export function ruleMultiplier(rule) {
  if (rule === 'double') return 2
  if (rule === 'triple') return 3
  return 1
}

export function applyRuleSweet(drink, state) {
  if (drink.kind === 'mirror') {
    return { ...drink, sweet: state.mirrorSweet }
  }
  const mult = ruleMultiplier(state.rule)
  if (drink.sweet > 0) return { ...drink, sweet: drink.sweet * mult }
  return { ...drink }
}

export function rollOffer(state, rng) {
  const pattern = pickWeighted(
    [
      { value: 'one', weight: 45 },
      { value: 'two', weight: 45 },
      { value: 'mild', weight: 5 },
      { value: 'strong', weight: 5 },
    ],
    rng,
  )
  const drinks = []
  if (pattern === 'one') drinks.push(strongDrink(state, rng), mildDrink(state, rng), mildDrink(state, rng))
  else if (pattern === 'two') drinks.push(strongDrink(state, rng), strongDrink(state, rng), mildDrink(state, rng))
  else if (pattern === 'mild') drinks.push(mildDrink(state, rng), mildDrink(state, rng), mildDrink(state, rng))
  else drinks.push(strongDrink(state, rng), strongDrink(state, rng), strongDrink(state, rng))

  if (state.rule === 'party') {
    drinks[0] = { kind: 'rainbow', name: '彩虹果奶', sweet: 9 }
  }
  if (state.unlocked.mirror && rng() < 0.22) {
    drinks[2] = { kind: 'mirror', name: '镜像瓶', sweet: state.mirrorSweet }
  }

  return drinks.map((drink, index) => ({
    ...applyRuleSweet(drink, state),
    id: `drink-${index}`,
  }))
}

export function shuffle(list, rng) {
  const next = list.slice()
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

export function createMeta() {
  return {
    mora: 100,
    xp: 0,
    cardLevels: { check: 1, spice: 1, double: 1, push: 1 },
    limitBonus: 0,
  }
}

export function startDuel(meta, chapter, duel, rng = Math.random) {
  const level = levelFromXp(meta.xp)
  const state = {
    ...meta,
    chapter,
    duel,
    round: 1,
    level,
    playerSat: 0,
    tartSat: 0,
    tartDrinks: 0,
    playerLimit: playerLimit(level, meta.limitBonus),
    tartLimit: tartagliaLimit(chapter, duel),
    hand: [],
    rule: null,
    pendingRule: null,
    unlocked: { water: false, rainbow: false, mirror: false },
    mirrorSweet: 0,
    phase: 'offer',
    offer: [],
    cups: [],
    freeReroll: true,
    reward: 0,
    rewardNote: '',
    selectedCard: null,
    doublePicks: [],
    pushReady: false,
    guessUsed: false,
    log: '先看清这三杯的甜度。',
    lastResult: null,
    outcome: null,
  }
  return dealOffer(state, rng)
}

export function dealOffer(state, rng) {
  const offer = rollOffer(state, rng)
  return {
    ...state,
    phase: 'offer',
    offer,
    cups: [],
    reward: offerReward(offer),
    rewardNote: rewardNote(offer),
    selectedCard: null,
    doublePicks: [],
    pushReady: false,
    guessUsed: false,
    freeReroll: true,
    log: '三杯甜度已经亮出。满意就接受，不满意可以更改。',
  }
}

export function rewardNote(drinks) {
  const counts = {}
  for (const drink of drinks) counts[drink.sweet] = (counts[drink.sweet] || 0) + 1
  const paired = Object.values(counts).some((count) => count >= 2)
  const triple = Object.values(counts).some((count) => count >= 3)
  const sum = drinks.reduce((total, drink) => total + Math.max(0, drink.sweet), 0)
  if (triple) return `甜度合计 ${sum}  三瓶同甜度 ×2`
  if (paired) return `甜度合计 ${sum}  两瓶同甜度 ×1.5`
  return `甜度合计 ${sum}`
}

export function rerollOffer(state, rng) {
  if (state.phase !== 'offer') return state
  if (!state.freeReroll && state.mora < REROLL_COST) {
    return { ...state, log: '摩拉不够，没法再更改。' }
  }
  const mora = state.freeReroll ? state.mora : state.mora - REROLL_COST
  const next = dealOffer({ ...state, mora, freeReroll: false }, rng)
  return { ...next, freeReroll: false, log: state.freeReroll ? '已经换了一批。本轮再更改要花摩拉。' : `花了 ${REROLL_COST} 摩拉，又换了一批。` }
}

export function acceptOffer(state, rng) {
  if (state.phase !== 'offer') return state
  const cups = shuffle(state.offer, rng).map((drink, index) => ({
    id: `cup-${index}`,
    drink,
    sweet: drink.sweet,
    revealed: false,
    spiced: false,
  }))
  return {
    ...state,
    phase: 'cards',
    cups,
    selectedCard: null,
    doublePicks: [],
    log: '杯子已经倒好并打乱。可以先出牌，再去选杯。',
  }
}

export function canPlay(state, cardId) {
  if (state.phase !== 'cards') return false
  if (!state.hand.includes(cardId)) return false
  const info = cardInfo(cardId, state.cardLevels[cardId])
  return state.playerSat >= info.req
}

export function selectCard(state, cardId) {
  if (!canPlay(state, cardId)) {
    const info = cardInfo(cardId, state.cardLevels[cardId])
    if (state.hand.includes(cardId) && state.playerSat < info.req) {
      return { ...state, log: `${info.name} 需要饱腹值达到 ${info.req}。` }
    }
    return state
  }
  if (cardId === 'push') {
    return {
      ...state,
      hand: state.hand.filter((id, index) => !(id === 'push' && state.hand.indexOf('push') === index)),
      pushReady: true,
      selectedCard: null,
      log: '推腹已备好。本轮你喝下的甜度会转给达达利亚。',
    }
  }
  return { ...state, selectedCard: cardId, doublePicks: [], log: cardInfo(cardId, state.cardLevels[cardId]).text }
}

export function cancelCard(state) {
  return { ...state, selectedCard: null, doublePicks: [], log: '已取消出牌。' }
}

function revealCup(cups, cupId) {
  return cups.map((cup) => (cup.id === cupId ? { ...cup, revealed: true } : cup))
}

export function playOnCup(state, cupId, rng) {
  if (state.phase !== 'cards' || !state.selectedCard) return state
  const cup = state.cups.find((item) => item.id === cupId)
  if (!cup) return state
  const cardId = state.selectedCard
  const info = cardInfo(cardId, state.cardLevels[cardId])

  if (cardId === 'check') {
    if (cup.revealed) return { ...state, log: '这杯已经翻开了。' }
    let cups = revealCup(state.cups, cupId)
    let log = `查杯：这杯甜度是 ${cup.sweet}。`
    const hidden = cups.filter((item) => !item.revealed)
    if (hidden.length && rng() < info.extra) {
      const extra = hidden[Math.floor(rng() * hidden.length)]
      cups = revealCup(cups, extra.id)
      log = `查杯：翻开了两杯，甜度分别是 ${cup.sweet} 和 ${extra.sweet}。`
    }
    return {
      ...state,
      cups,
      hand: removeOne(state.hand, cardId),
      selectedCard: null,
      log,
    }
  }

  if (cardId === 'spice') {
    const sweet = Math.min(SWEET_CAP, cup.sweet * info.mult)
    const cups = state.cups.map((item) => (item.id === cupId ? { ...item, sweet, spiced: true, revealed: true } : item))
    return {
      ...state,
      cups,
      hand: removeOne(state.hand, cardId),
      selectedCard: null,
      log: `加料：这杯甜度变成 ${sweet}。`,
    }
  }

  return state
}

function removeOne(hand, cardId) {
  const index = hand.indexOf(cardId)
  if (index < 0) return hand
  return hand.filter((_, itemIndex) => itemIndex !== index)
}

export function beginPick(state) {
  if (state.phase !== 'cards') return state
  return { ...state, phase: 'pick', selectedCard: null, log: '点一杯喝下去。剩下的由达达利亚选。' }
}

export function guessSweetest(state, cupId) {
  if (state.phase !== 'pick' || state.guessUsed) return state
  const cup = state.cups.find((item) => item.id === cupId)
  if (!cup) return state
  const sweetest = Math.max(...state.cups.map((item) => item.sweet))
  const correct = cup.sweet === sweetest
  return {
    ...state,
    guessUsed: true,
    mora: correct ? state.mora + 10 : state.mora,
    log: correct ? '猜对了，最甜的就是这杯。摩拉 +10。' : '没猜中。这杯不是最甜的。',
  }
}

export function tartagliaPick(cups, rng) {
  if (cups.length === 1) return cups[0]
  const ordered = cups.slice().sort((a, b) => a.sweet - b.sweet)
  if (rng() < 0.7) return ordered[0]
  return cups[Math.floor(rng() * cups.length)]
}

function drawCard(state, rng) {
  const cardId = pickWeighted(
    [
      { value: 'check', weight: 40 },
      { value: 'double', weight: 25 },
      { value: 'spice', weight: 20 },
      { value: 'push', weight: 15 },
    ],
    rng,
  )
  const limit = handLimit(state.level)
  if (state.hand.length >= limit) {
    return { hand: state.hand, mora: state.mora + 8, drawn: null, discarded: cardId }
  }
  return { hand: [...state.hand, cardId], mora: state.mora, drawn: cardId, discarded: null }
}

function applyGain(current, gain) {
  return current + gain
}

export function resolveDrink(state, playerCupIds, rng) {
  if (state.phase !== 'pick' && state.phase !== 'cards') return state
  const playerCups = playerCupIds.map((id) => state.cups.find((cup) => cup.id === id)).filter(Boolean)
  if (!playerCups.length) return state
  const remaining = state.cups.filter((cup) => !playerCupIds.includes(cup.id))
  const tartCup = tartagliaPick(remaining, rng)
  const leftover = remaining.find((cup) => cup.id !== tartCup.id) || null

  let playerGain = playerCups.reduce((sum, cup) => sum + cup.sweet, 0)
  if (state.doubleHalf) playerGain = Math.trunc(playerGain / 2)
  let tartGain = tartCup.sweet
  let tartLimit = state.tartLimit
  let pushed = 0
  if (state.pushReady && playerGain > 0) {
    pushed = playerGain
    tartGain += playerGain
    playerGain = 0
    const pushInfo = cardInfo('push', state.cardLevels.push)
    const drop = Math.max(0, pushInfo.level - 1)
    tartLimit = Math.max(1, tartLimit - drop)
  }

  const playerSat = applyGain(state.playerSat, playerGain)
  const tartSat = applyGain(state.tartSat, tartGain)
  const xp = state.xp + Math.max(0, playerCups.reduce((sum, cup) => sum + cup.sweet, 0))
  const level = levelFromXp(xp)
  const nextPlayerLimit = playerLimit(level, state.limitBonus)
  const drawn = drawCard({ ...state, level, xp }, rng)
  const reward = state.reward
  const mora = drawn.mora + reward

  const cups = state.cups.map((cup) => ({ ...cup, revealed: true }))
  const playerLost = playerSat >= nextPlayerLimit
  const tartLost = tartSat >= tartLimit
  let outcome = null
  let phase = 'reveal'
  let log = `你喝了 ${playerCups.map((cup) => cup.sweet).join('、')}，达达利亚喝了 ${tartCup.sweet}。`
  if (pushed) log += ` 推腹把 ${pushed} 点饱腹转给了他。`
  if (leftover) log += ` 剩下那杯是 ${leftover.sweet}。`
  log += ` 挑战奖励摩拉 +${reward}。`
  if (drawn.drawn) log += ` 获得手牌「${CARDS[drawn.drawn].name}」。`
  if (drawn.discarded) log += ` 手牌已满，「${CARDS[drawn.discarded].name}」换成了 8 摩拉。`

  let settledMora = mora
  if (playerLost && tartLost) {
    outcome = 'draw'
    phase = 'result'
    settledMora += 10
    log = '双方都到了饱腹上限，本局平局。摩拉 +10。'
  } else if (tartLost) {
    outcome = 'win'
    phase = 'result'
    const over = tartSat - tartLimit
    const bonus = 40 + (over >= 10 ? 20 : 0)
    settledMora += bonus
    log = over >= 10 ? `达达利亚超出饱腹上限，大胜。摩拉 +${bonus}。` : `达达利亚超出饱腹上限，你赢了。摩拉 +${bonus}。`
  } else if (playerLost) {
    outcome = 'lose'
    phase = 'result'
    log = '你的饱腹值到了上限，这局输了。'
  }

  const tartDrinks = state.tartDrinks + 1

  return {
    ...state,
    cups,
    playerSat,
    tartSat,
    tartLimit,
    tartDrinks,
    xp,
    level,
    playerLimit: nextPlayerLimit,
    hand: drawn.hand,
    mora: settledMora,
    phase,
    outcome,
    selectedCard: null,
    doublePicks: [],
    pushReady: false,
    doubleHalf: false,
    lastResult: {
      playerCups: playerCups.map((cup) => cup.sweet),
      tartSweet: tartCup.sweet,
      leftover: leftover ? leftover.sweet : null,
      reward,
      drawn: drawn.drawn,
      pushed,
    },
    log,
  }
}

export function chooseCup(state, cupId, rng) {
  if (state.phase !== 'pick') return state
  return resolveDrink(state, [cupId], rng)
}

export function chooseDoubleCup(state, cupId, rng) {
  if (state.phase !== 'cards' || state.selectedCard !== 'double') return state
  if (state.doublePicks.includes(cupId)) return state
  const picks = [...state.doublePicks, cupId]
  if (picks.length < 2) {
    return { ...state, doublePicks: picks, log: '再选一杯。双份会让你喝两杯。' }
  }
  const info = cardInfo('double', state.cardLevels.double)
  const half = rng() < info.half
  const next = {
    ...state,
    hand: removeOne(state.hand, 'double'),
    selectedCard: null,
    doublePicks: picks,
    doubleHalf: half,
    phase: 'pick',
  }
  const resolved = resolveDrink(next, picks, rng)
  return half ? { ...resolved, log: `${resolved.log} 双份让这两杯的饱腹变化减半。` } : resolved
}

export function continueReveal(state, rng) {
  if (state.phase !== 'reveal') return state
  if (state.tartDrinks > 0 && state.tartDrinks % 3 === 0) return proposeRule(state, rng)
  return dealOffer({ ...state, round: state.round + 1 }, rng)
}

export function proposeRule(state, rng) {
  const pool = Object.values(RULES).filter((rule) => rule.chapter <= state.chapter && rule.id !== state.rule)
  const picked = pool[Math.floor(rng() * pool.length)] || RULES.double
  return {
    ...state,
    phase: 'rule',
    pendingRule: picked.id,
    log: `达达利亚喝满三杯，提出新规则「${picked.name}」。`,
  }
}

export function acceptRule(state, rng) {
  if (state.phase !== 'rule' || !state.pendingRule) return state
  return applyRule({ ...state, rule: state.pendingRule, pendingRule: null }, rng)
}

export function rerollRule(state, rng) {
  if (state.phase !== 'rule') return state
  if (state.mora < RULE_REROLL_COST) return { ...state, log: '摩拉不够，没法更改规则。' }
  const pool = Object.values(RULES).filter((rule) => rule.chapter <= state.chapter && rule.id !== state.pendingRule)
  const picked = pool[Math.floor(rng() * pool.length)] || RULES.water
  return {
    ...state,
    mora: state.mora - RULE_REROLL_COST,
    pendingRule: picked.id,
    log: `花了 ${RULE_REROLL_COST} 摩拉，规则换成「${picked.name}」。`,
  }
}

export function applyRule(state, rng) {
  const unlocked = { ...state.unlocked }
  let tartSat = state.tartSat
  let mirrorSweet = state.mirrorSweet
  if (state.rule === 'water') unlocked.water = true
  if (state.rule === 'rainbow' || state.rule === 'party') unlocked.rainbow = true
  if (state.rule === 'mirror') {
    unlocked.mirror = true
    tartSat = Math.floor(state.tartSat / 2)
    mirrorSweet = tartSat
  }
  return dealOffer(
    {
      ...state,
      unlocked,
      tartSat,
      mirrorSweet,
      round: state.round + 1,
      phase: 'offer',
      log: `规则「${RULES[state.rule].name}」生效。`,
    },
    rng,
  )
}

export function nextAfterResult(state, rng) {
  if (state.phase !== 'result') return state
  if (state.outcome === 'draw') {
    return startDuel(metaOf(state), state.chapter, state.duel, rng)
  }
  if (state.outcome === 'lose') {
    return { ...state, phase: 'ending', log: '这轮没撑住。再开一局会回到初始状态。' }
  }
  if (state.duel >= 3 && state.chapter >= 3) {
    return { ...state, phase: 'ending', outcome: 'clear', log: '三章都喝完了。达达利亚认输。' }
  }
  return { ...state, phase: 'shop', log: '可以花摩拉强化，再进入下一局。' }
}

export function buyUpgrade(state, cardId) {
  if (state.phase !== 'shop') return state
  if (state.mora < SHOP_COST) return { ...state, log: '摩拉不够。' }
  if (state.cardLevels[cardId] >= 4) return { ...state, log: '这张牌已经满级。' }
  return {
    ...state,
    mora: state.mora - SHOP_COST,
    cardLevels: { ...state.cardLevels, [cardId]: state.cardLevels[cardId] + 1 },
    log: `${CARDS[cardId].name} 升到 ${state.cardLevels[cardId] + 1 >= 4 ? 'MAX' : `Lv.${state.cardLevels[cardId] + 1}`}。`,
  }
}

export function buyLimit(state) {
  if (state.phase !== 'shop') return state
  if (state.mora < SHOP_COST) return { ...state, log: '摩拉不够。' }
  const limitBonus = state.limitBonus + 3
  return {
    ...state,
    mora: state.mora - SHOP_COST,
    limitBonus,
    playerLimit: playerLimit(state.level, limitBonus),
    log: '饱腹上限 +3。',
  }
}

export function leaveShop(state, rng) {
  if (state.phase !== 'shop') return state
  const chapter = state.duel >= 3 ? state.chapter + 1 : state.chapter
  const duel = state.duel >= 3 ? 1 : state.duel + 1
  return startDuel(metaOf(state), chapter, duel, rng)
}

export function metaOf(state) {
  return {
    mora: state.mora,
    xp: state.xp,
    cardLevels: { ...state.cardLevels },
    limitBonus: state.limitBonus,
  }
}

export function runFinished(state) {
  return Boolean(state && state.phase === 'ending' && (state.outcome === 'lose' || state.outcome === 'clear'))
}

export function closedRunSave(state) {
  const meta = createMeta()
  return {
    ...meta,
    chapter: state && state.outcome === 'clear' ? 3 : (state && state.chapter) || 1,
    duel: (state && state.duel) || 1,
    round: 1,
    level: 1,
    playerSat: 0,
    tartSat: 0,
    tartDrinks: 0,
    playerLimit: playerLimit(1, 0),
    tartLimit: tartagliaLimit(1, 1),
    hand: [],
    rule: null,
    pendingRule: null,
    unlocked: { water: false, rainbow: false, mirror: false },
    mirrorSweet: 0,
    phase: 'ending',
    offer: [],
    cups: [],
    freeReroll: true,
    reward: 0,
    rewardNote: '',
    selectedCard: null,
    doublePicks: [],
    pushReady: false,
    guessUsed: false,
    log: state && state.log ? state.log : '这轮已经结束。再开一局会回到初始状态。',
    lastResult: null,
    outcome: state && state.outcome === 'clear' ? 'clear' : 'lose',
  }
}

export function legacyCarryover(state) {
  if (!state || runFinished(state)) return false
  const level = levelFromXp(Number(state.xp) || 0)
  const chapter = Number(state.chapter) || 1
  if (chapter <= 1 && level >= 6) return true
  if (chapter <= 2 && level >= 11) return true
  return false
}

export function normalizeLoadedSave(state) {
  if (!state) return null
  if (runFinished(state)) return closedRunSave(state)
  if (legacyCarryover(state)) return null
  return state
}

export function metaAfterRunEnd() {
  return createMeta()
}

export function metaForNewRun(state) {
  if (runFinished(state) || legacyCarryover(state)) return metaAfterRunEnd(state)
  return state ? metaOf(state) : createMeta()
}

export function newRun(meta, rng = Math.random) {
  return startDuel({ ...createMeta(), ...meta, limitBonus: meta.limitBonus || 0 }, 1, 1, rng)
}

export function serialize(state) {
  return JSON.stringify({ version: 1, state })
}

export function deserialize(raw) {
  const data = JSON.parse(raw)
  if (!data || data.version !== 1 || !data.state) return null
  return data.state
}
