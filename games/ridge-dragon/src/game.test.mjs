import assert from 'node:assert/strict'
import {
  applyDig,
  cameraY,
  connectedColors,
  canFallTile,
  createMeta,
  createRun,
  deserialize,
  recordOf,
  updateRecord,
  metersOf,
  ensureRows,
  serialize,
  settleBoard,
  movePlayer,
  stepRun,
  tileAt,
  tickFallingRocks,
  tickFalls,
  tickLasers,
  tickSpikes,
  updateDepth,
  HAZARD_METERS,
} from './game.js'

const run = createRun('easy', () => 0.2)
assert.equal(run.lives, 3)
assert.equal(run.fuel, 100)
assert.equal(metersOf(2), 0)
assert.equal(metersOf(52), 100)

run.rows[4][3] = { type: 'color', color: 1 }
run.rows[4][4] = { type: 'color', color: 1 }
run.rows[5][3] = { type: 'color', color: 2 }
assert.equal(connectedColors(run, 3, 4).length, 2)

run.player = { x: 3, y: 3, facing: 'down', vy: 0, onGround: true, fallFrom: 3 }
const dug = applyDig(run, () => 0.2)
assert.equal(tileAt(dug, 3, 4).type, 'empty')
assert.equal(tileAt(dug, 4, 4).type, 'empty')
assert.ok(dug.score > 0)

const deep = updateDepth({ ...dug, player: { ...dug.player, y: 52 }, reachedMarks: [], prompt: '', promptUntil: 0 })
assert.equal(deep.depth, 100)
assert.equal(deep.prompt, '已向下 100 米')

const saved = deserialize(serialize({ meta: { best: 120, bestScore: 860 }, run: dug }))
assert.equal(recordOf(saved.meta, 'easy').best, 120)
assert.equal(recordOf(saved.meta, 'easy').bestScore, 860)
assert.equal(recordOf(saved.meta, 'hard').best, 0)
assert.equal(saved.run.lives, 3)
assert.equal(recordOf(createMeta(), 'easy').bestScore, 0)
const split = updateRecord(updateRecord(createMeta(), 'easy', 80, 200), 'hard', 240, 900)
assert.equal(recordOf(split, 'easy').best, 80)
assert.equal(recordOf(split, 'hard').best, 240)
assert.equal(recordOf(split, 'normal').best, 0)

assert.equal(canFallTile({ type: 'spike', dir: 'down' }), false)
const spikeStay = createRun('easy', () => 0.2)
spikeStay.rows[4][2] = { type: 'spike', dir: 'left', phase: 'idle', timer: 0, armed: false }
spikeStay.rows[5][2] = { type: 'empty' }
spikeStay.rows[6][2] = { type: 'color', color: 0 }
spikeStay.player = { x: 3, y: 3, facing: 'down', vy: 0, onGround: true, fallFrom: 3 }
const spikeSettled = settleBoard(spikeStay)
assert.equal(spikeSettled.pendingFalls.some((item) => item.x === 2 && item.y === 4), false)
const spikeHeld = tickFalls(spikeSettled, 1.2)
assert.equal(tileAt(spikeHeld, 2, 4).type, 'spike')
assert.equal(spikeHeld.fallingRocks.length, 0)

const fall = createRun('easy', () => 0.2)
fall.rows[4][2] = { type: 'color', color: 1 }
fall.rows[5][2] = { type: 'empty' }
fall.rows[6][2] = { type: 'color', color: 0 }
fall.player = { x: 3, y: 3, facing: 'down', vy: 0, onGround: true, fallFrom: 3 }
const shaken = settleBoard(fall)
assert.ok(shaken.pendingFalls.some((item) => item.x === 2 && item.y === 4))
const stillShaking = tickFalls(shaken, 0.4)
assert.equal(tileAt(stillShaking, 2, 4).type, 'color')
assert.equal(stillShaking.fallingRocks.length, 0)
const released = tickFalls(stillShaking, 0.7)
assert.equal(tileAt(released, 2, 4).type, 'empty')
assert.equal(released.fallingRocks.length, 1)
const dropped = tickFallingRocks(released, 0.2)
assert.ok(dropped.fallingRocks[0].y > 4)
assert.ok(dropped.fallingRocks[0].vy < 18 * 0.2)

const crush = createRun('easy', () => 0.2)
crush.player = { x: 3, y: 5, facing: 'down', vy: 0, onGround: true, fallFrom: 5 }
crush.fallingRocks = [{ x: 3, y: 4.1, vy: 4, tile: { type: 'color', color: 2 }, struck: false }]
const crushed = tickFallingRocks(crush, 0.05)
assert.equal(crushed.lives, 2)
assert.equal(crushed.fallingRocks.length, 0)
assert.notEqual(tileAt(crushed, 3, 4).color, 2)

const safe = createRun('easy', () => 0.2)
safe.player = { x: 3, y: 5, facing: 'down', vy: 0, onGround: true, fallFrom: 5 }
safe.fallingRocks = [{ x: 2, y: 4.1, vy: 4, tile: { type: 'color', color: 2 }, struck: false }]
const missed = tickFallingRocks(safe, 0.05)
assert.equal(missed.lives, 3)

const gone = createRun('easy', () => 0.2)
gone.player = { x: 3, y: 20, facing: 'down', vy: 0, onGround: true, fallFrom: 20 }
gone.fallingRocks = [{ x: 1, y: cameraY(gone) - 2, vy: 1, tile: { type: 'color', color: 0 }, struck: false }]
const culled = tickFallingRocks(gone, 0.016)
assert.equal(culled.fallingRocks.length, 0)

const walker = createRun('easy', () => 0.3)
walker.rows[2][2] = { type: 'empty' }
walker.rows[3][2] = { type: 'color', color: 1 }
const turning = movePlayer(walker, 'left')
assert.equal(turning.player.tx, 2)
assert.equal(turning.player.x, 3)
const sliding = stepRun(turning, 0.05, () => 0.3)
assert.ok(sliding.player.x < 3 && sliding.player.x > 2)

const hurtRun = createRun('easy', () => 0.3)
hurtRun.player = { x: 3, tx: 3, y: 5, facing: 'down', vy: 0, onGround: true, fallFrom: 5 }
hurtRun.fallingRocks = [{ x: 3, y: 4.1, vy: 4, tile: { type: 'color', color: 2 }, struck: false }]
const hurtOnce = tickFallingRocks(hurtRun, 0.05)
assert.equal(hurtOnce.lives, 2)
assert.ok(hurtOnce.invincible > 1)
const hurtAgain = tickFallingRocks({
  ...hurtOnce,
  fallingRocks: [{ x: 3, y: 4.1, vy: 4, tile: { type: 'color', color: 1 }, struck: false }],
}, 0.05)
assert.equal(hurtAgain.lives, 2)

const crystalRun = createRun('easy', () => 0.3)
crystalRun.rows[2][4] = { type: 'empty' }
crystalRun.rows[3][4] = { type: 'crystal' }
crystalRun.rows[4][4] = { type: 'color', color: 1 }
crystalRun.player = { x: 3, tx: 3, y: 2, facing: 'right', vy: 0, onGround: true, fallFrom: 2 }
crystalRun.fuel = 50
const steppedOnCrystal = movePlayer(crystalRun, 'right')
let fallen = steppedOnCrystal
for (let i = 0; i < 20; i += 1) fallen = stepRun(fallen, 0.05, () => 0.3)
assert.equal(tileAt(fallen, 4, 3).type, 'empty')
assert.ok(fallen.fuel > 50)
assert.ok(fallen.player.y >= 3)

const stepped = stepRun(createRun('easy', () => 0.3), 0.016, () => 0.3)
assert.equal(stepped.lives, 3)
assert.ok(stepped.pendingFalls.length < 20)
assert.ok(stepped.rows.length < 80)

assert.equal(HAZARD_METERS, 200)
assert.equal(metersOf(102), 200)
const shallowHazards = createRun('hard', () => 0.3)
ensureRows(shallowHazards, 101, () => 0.3)
assert.equal(shallowHazards.rows.slice(0, 102).some((row) => row.some((tile) => tile.type === 'spike')), false)
const deepHazards = createRun('hard', () => 0.3)
deepHazards.player = { x: 3, tx: 3, y: 104, facing: 'down', vy: 0, onGround: true, fallFrom: 104 }
deepHazards.maxDepth = 204
const spawned = stepRun(deepHazards, 0.016, () => 0.3)
assert.ok(spawned.rows.slice(102).some((row) => row.some((tile) => tile.type === 'spike' && tile.dir)))

const spikeRun = createRun('easy', () => 0.3)
for (let y = 0; y <= 106; y += 1) {
  if (!spikeRun.rows[y]) spikeRun.rows[y] = Array.from({ length: 7 }, () => ({ type: 'empty' }))
}
spikeRun.rows[103] = Array.from({ length: 7 }, () => ({ type: 'empty' }))
spikeRun.rows[104] = Array.from({ length: 7 }, () => ({ type: 'empty' }))
spikeRun.rows[105] = Array.from({ length: 7 }, () => ({ type: 'color', color: 1 }))
spikeRun.rows[104][3] = { type: 'spike', dir: 'up', phase: 'idle', timer: 0, armed: false }
spikeRun.player = { x: 3, tx: 3, y: 103, facing: 'down', vy: 0, onGround: true, fallFrom: 103 }
spikeRun.maxDepth = 202
tickSpikes(spikeRun, 0.1)
assert.equal(spikeRun.rows[104][3].phase, 'warn')
tickSpikes(spikeRun, 0.5)
assert.equal(spikeRun.rows[104][3].phase, 'extend')
const spiked = stepRun({
  ...spikeRun,
  rows: spikeRun.rows.map((row) => row.map((tile) => ({ ...tile }))),
  player: { ...spikeRun.player },
  lasers: [],
  fallingRocks: [],
  pendingFalls: [],
}, 0.05, () => 0.3)
assert.equal(spiked.lives, 2)

const laserWarn = createRun('easy', () => 0.3)
for (let y = 0; y <= 106; y += 1) {
  if (!laserWarn.rows[y]) laserWarn.rows[y] = Array.from({ length: 7 }, () => ({ type: 'empty' }))
}
laserWarn.rows[104] = Array.from({ length: 7 }, () => ({ type: 'empty' }))
laserWarn.rows[105] = Array.from({ length: 7 }, () => ({ type: 'color', color: 1 }))
laserWarn.player = { x: 3, tx: 3, y: 104, facing: 'down', vy: 0, onGround: true, fallFrom: 104 }
laserWarn.maxDepth = 204
laserWarn.lasers = [{ dir: 'v', x: 3, y: 106, phase: 'warn', timer: 1 }]
const warned = stepRun(laserWarn, 0.05, () => 0.99)
assert.equal(warned.lives, 3)
assert.equal(warned.lasers[0].phase, 'warn')
const laserFire = {
  ...warned,
  lasers: [{ dir: 'h', x: 1, y: 104, phase: 'fire', timer: 0.4 }],
  invincible: 0,
}
const beamed = stepRun(laserFire, 0.05, () => 0.99)
assert.equal(beamed.lives, 2)

const earlyLaser = createRun('easy', () => 0.3)
earlyLaser.lasers = [{ dir: 'v', x: 3, y: 5, phase: 'warn', timer: 1 }]
tickLasers(earlyLaser, 0.2, () => 0)
assert.equal(earlyLaser.lasers.length, 0)

console.log('ridge dragon tests passed')
