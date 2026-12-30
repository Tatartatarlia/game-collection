import assert from 'node:assert/strict'
import {
  addFeathers,
  buyMagnetTier,
  buyTalent,
  buyUpgrade,
  createState,
  deserialize,
  featherGain,
  magnetStats,
  offlineGain,
  serialize,
  talentLevel,
  unlockReadyChicks,
  upgradeCap,
  upgradeCost,
} from './game.js'

const start = createState(1000)
assert.equal(magnetStats(start).suction, 2.5)
assert.equal(magnetStats(start).range, 0.3)
assert.equal(upgradeCost(start, 'suction'), 20)
assert.equal(upgradeCap(start), 5)

const poor = buyUpgrade(start, 'suction')
assert.equal(poor.ok, false)

const rich = { ...start, feathers: 500, totalFeathers: 500 }
const upgraded = buyUpgrade(rich, 'suction')
assert.equal(upgraded.ok, true)
assert.equal(upgraded.state.upgrades.suction, 1)
assert.equal(magnetStats(upgraded.state).suction, 2.8)
assert.ok(upgradeCost(upgraded.state, 'suction') > 20)

const capped = buyUpgrade({ ...rich, upgrades: { suction: 5, double: 0, range: 0 } }, 'suction')
assert.equal(capped.ok, false)
assert.equal(capped.message, '这一阶已经升满，先升级磁铁。')

const magnet = buyMagnetTier({ ...start, feathers: 180 })
assert.equal(magnet.ok, true)
assert.equal(magnet.state.magnetTier, 1)
assert.equal(magnet.state.feathers, 0)
assert.equal(upgradeCap(magnet.state), 9)

assert.equal(featherGain(start, 'normal', () => 0.9), 3)
assert.equal(featherGain(start, 'chubby', () => 0.9), 5)
assert.equal(featherGain(start, 'normal', () => 0), 6)

const unlocked = unlockReadyChicks(addFeathers(start, 180))
assert.ok(unlocked.state.unlockedChicks.includes('chubby'))
assert.equal(unlocked.newly[0].id, 'chubby')

const talent = buyTalent({ ...start, feathers: 80 }, 'recycle')
assert.equal(talent.ok, true)
assert.equal(talentLevel(talent.state, 'recycle'), 1)
assert.equal(featherGain(talent.state, 'normal', () => 0.9), 3)

const recycled = featherGain({ ...talent.state, talents: { ...talent.state.talents, recycle: 1 } }, 'chubby', () => 0.9)
assert.equal(recycled, 5)

const saved = deserialize(serialize({ ...rich, lastSeen: 1000 }))
assert.equal(saved.feathers, 500)
assert.equal(saved.magnetTier, 0)

const migrated = deserialize(JSON.stringify({
  version: 1,
  state: { ...start, talents: { recycle: true, flock: false, train: false, slide: false, offline: false } },
}))
assert.equal(talentLevel(migrated, 'recycle'), 1)

const offline = offlineGain({ ...start, lastSeen: 1000, talents: { ...start.talents, offline: 1 } }, 1000 + 60000)
assert.ok(offline.gained > 0)

console.log('chick park tests passed')
