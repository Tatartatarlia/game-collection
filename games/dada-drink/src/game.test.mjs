import assert from 'node:assert/strict'
import {
  acceptOffer,
  beginPick,
  buyUpgrade,
  cardInfo,
  chooseCup,
  continueReveal,
  createMeta,
  deserialize,
  handLimit,
  levelFromXp,
  legacyCarryover,
  metaAfterRunEnd,
  metaForNewRun,
  newRun,
  normalizeLoadedSave,
  runFinished,
  offerReward,
  playOnCup,
  playerLimit,
  rerollOffer,
  resolveDrink,
  selectCard,
  serialize,
  startDuel,
  tartagliaLimit,
} from './game.js'

function seq(values) {
  let index = 0
  return () => {
    const value = values[index % values.length]
    index += 1
    return value
  }
}

const reward = offerReward([
  { sweet: 5 },
  { sweet: 5 },
  { sweet: 1 },
])
assert.equal(reward, 16)

assert.equal(levelFromXp(0), 1)
assert.equal(levelFromXp(20), 2)
assert.equal(playerLimit(1), 18)
assert.equal(handLimit(1), 2)
assert.equal(handLimit(2), 3)
assert.equal(tartagliaLimit(1, 1), 16)
assert.equal(cardInfo('spice', 1).mult, 2)
assert.equal(cardInfo('spice', 2).mult, 3)

const rng = seq([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.15])
let state = startDuel(createMeta(), 1, 1, rng)
assert.equal(state.phase, 'offer')
assert.equal(state.offer.length, 3)
assert.equal(state.freeReroll, true)

const before = state.mora
state = rerollOffer(state, rng)
assert.equal(state.mora, before)
assert.equal(state.freeReroll, false)

state = acceptOffer(state, rng)
assert.equal(state.phase, 'cards')
assert.equal(state.cups.length, 3)
assert.deepEqual(
  state.cups.map((cup) => cup.sweet).sort((a, b) => a - b),
  state.offer.map((drink) => drink.sweet).sort((a, b) => a - b),
)
assert.ok(state.cups.every((cup) => cup.revealed === false))

state = {
  ...state,
  hand: ['check', 'spice'],
  playerSat: 12,
  cups: state.cups.map((cup, index) => ({ ...cup, sweet: [1, 5, 9][index], revealed: false })),
}
state = selectCard(state, 'check')
state = playOnCup(state, state.cups[0].id, () => 0.99)
assert.equal(state.cups[0].revealed, true)
assert.equal(state.hand.includes('check'), false)

state = selectCard(state, 'spice')
state = playOnCup(state, state.cups[1].id, () => 0.1)
assert.equal(state.cups[1].sweet, 10)
assert.equal(state.cups[1].revealed, true)

state = beginPick(state)
const tartBefore = state.tartSat
const playerBefore = state.playerSat
state = chooseCup(state, state.cups[2].id, () => 0.1)
assert.equal(state.phase === 'reveal' || state.phase === 'result', true)
assert.equal(state.playerSat, playerBefore + 9)
assert.ok(state.tartSat === tartBefore + 1 || state.tartSat === tartBefore + 10)
assert.ok(state.cups.every((cup) => cup.revealed))

let duel = startDuel(createMeta(), 1, 1, () => 0.2)
duel = acceptOffer(duel, () => 0.3)
duel = beginPick(duel)
duel = {
  ...duel,
  playerSat: 17,
  playerLimit: 18,
  cups: duel.cups.map((cup, index) => ({ ...cup, sweet: index === 0 ? 1 : 5 })),
}
duel = chooseCup(duel, duel.cups[0].id, () => 0)
assert.equal(duel.outcome, 'lose')
assert.equal(duel.phase, 'result')

let win = startDuel(createMeta(), 1, 1, () => 0.2)
win = acceptOffer(win, () => 0.4)
win = beginPick(win)
win = {
  ...win,
  tartSat: 15,
  tartLimit: 16,
  cups: win.cups.map((cup, index) => ({ ...cup, sweet: index === 0 ? 1 : 5 })),
}
win = resolveDrink(win, [win.cups[0].id], () => 0)
assert.equal(win.outcome, 'win')
assert.ok(win.tartSat >= win.tartLimit)

let pushed = startDuel(createMeta(), 1, 1, () => 0.2)
pushed = acceptOffer(pushed, () => 0.4)
pushed = {
  ...pushed,
  hand: ['push'],
  playerSat: 8,
  cups: pushed.cups.map((cup, index) => ({ ...cup, sweet: [5, 1, 1][index] })),
}
pushed = selectCard(pushed, 'push')
assert.equal(pushed.pushReady, true)
pushed = beginPick(pushed)
const satBeforePush = pushed.playerSat
pushed = chooseCup(pushed, pushed.cups[0].id, () => 0)
assert.equal(pushed.playerSat, satBeforePush)
assert.ok(pushed.tartSat >= 5)

let doubled = startDuel(createMeta(), 1, 1, () => 0.2)
doubled = acceptOffer(doubled, () => 0.5)
doubled = {
  ...doubled,
  hand: ['double'],
  playerSat: 2,
  cups: doubled.cups.map((cup, index) => ({ ...cup, sweet: [1, 5, 9][index] })),
}
doubled = selectCard(doubled, 'double')
doubled = resolveDrink({ ...doubled, doubleHalf: false, phase: 'pick' }, [doubled.cups[0].id, doubled.cups[1].id], () => 0)
assert.deepEqual(doubled.lastResult.playerCups, [1, 5])
assert.equal(doubled.lastResult.tartSweet, 9)

let ruled = startDuel(createMeta(), 1, 1, () => 0.25)
ruled = { ...ruled, phase: 'reveal', tartDrinks: 3, round: 2 }
ruled = continueReveal(ruled, () => 0)
assert.equal(ruled.phase, 'rule')
assert.ok(ruled.pendingRule)

const saved = deserialize(serialize(newRun(createMeta(), () => 0.33)))
assert.equal(saved.phase, 'offer')
assert.equal(saved.mora, 100)

let shop = { ...createMeta(), phase: 'shop', cardLevels: { check: 1, spice: 1, double: 1, push: 1 }, mora: 80 }
shop = buyUpgrade(shop, 'check')
assert.equal(shop.cardLevels.check, 2)
assert.equal(shop.mora, 30)

const lost = {
  ...createMeta(),
  phase: 'ending',
  outcome: 'lose',
  mora: 240,
  xp: 30,
  limitBonus: 3,
  cardLevels: { check: 3, spice: 2, double: 2, push: 4 },
}
const restarted = metaAfterRunEnd(lost)
assert.equal(restarted.mora, 100)
assert.deepEqual(restarted.cardLevels, { check: 1, spice: 1, double: 1, push: 1 })
assert.equal(restarted.xp, 0)
assert.equal(restarted.limitBonus, 0)
assert.equal(metaForNewRun(lost).mora, 100)
assert.equal(metaForNewRun(lost).xp, 0)
assert.equal(runFinished({ ...lost, outcome: 'clear' }), true)
assert.equal(metaForNewRun({ ...lost, outcome: 'clear' }).mora, 100)
assert.equal(metaForNewRun({ ...lost, outcome: 'clear' }).xp, 0)
assert.deepEqual(metaForNewRun({ ...lost, outcome: 'clear' }).cardLevels, { check: 1, spice: 1, double: 1, push: 1 })

const clearedSave = normalizeLoadedSave({
  ...lost,
  outcome: 'clear',
  chapter: 3,
  duel: 3,
  level: 11,
  xp: 520,
})
assert.equal(clearedSave.phase, 'ending')
assert.equal(clearedSave.outcome, 'clear')
assert.equal(clearedSave.xp, 0)
assert.equal(clearedSave.level, 1)
assert.equal(clearedSave.mora, 100)
assert.equal(runFinished(clearedSave), true)

const leftover = {
  ...createMeta(),
  phase: 'offer',
  chapter: 1,
  duel: 1,
  round: 1,
  level: 11,
  xp: 520,
  mora: 100,
  limitBonus: 0,
  cardLevels: { check: 1, spice: 1, double: 1, push: 1 },
}
assert.equal(legacyCarryover(leftover), true)
assert.equal(normalizeLoadedSave(leftover), null)
assert.equal(metaForNewRun(leftover).xp, 0)
assert.equal(metaForNewRun(leftover).mora, 100)

const midRun = {
  ...createMeta(),
  phase: 'offer',
  chapter: 2,
  duel: 1,
  level: 4,
  xp: 80,
  mora: 180,
}
assert.equal(legacyCarryover(midRun), false)
assert.equal(normalizeLoadedSave(midRun).xp, 80)
assert.equal(metaForNewRun(midRun).xp, 80)

console.log('dada drink tests passed')
