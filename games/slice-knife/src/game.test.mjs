import assert from 'node:assert/strict'
import {
  MAX_JUMPS, MAX_PENALTY, START_OFFSET, SHAPES, COLORS,
  createRun, createMeta, currentSegment, makeSegment, jump, slam, step,
  serialize, deserialize, restartSegment, columnTop,
} from './game.js'

const run = (r, seconds) => { for (let t = 0; t < seconds; t += 1 / 120) step(r, 1 / 120) }

// 不操作时停在原地，跳跃才前进
{
  const r = createRun(1)
  run(r, 2)
  assert.equal(r.knife.x, START_OFFSET)
  jump(r)
  run(r, 1)
  assert.ok(r.knife.grounded && r.knife.x > START_OFFSET + 100)
  const x = r.knife.x
  run(r, 1)
  assert.equal(r.knife.x, x)
}

// 四段跳
{
  const r = createRun(1)
  for (let i = 0; i < MAX_JUMPS; i++) assert.equal(jump(r), true)
  assert.equal(jump(r), false)
  assert.equal(r.knife.jumps, 4)
  // 下落
  run(r, 0.1)
  assert.ok(r.knife.vy > 0)
  assert.equal(slam(r), true)
  assert.ok(r.knife.vy < -1000)
  run(r, 0.3)
  assert.equal(r.knife.grounded, true)
  assert.equal(r.knife.jumps, 0)
}

// 路段生成
{
  const seen = new Set()
  const shapes = new Set()
  const colors = new Set()
  for (let i = 0; i < 200; i++) {
    const s = makeSegment(42, i, 0)
    seen.add(s.spikes.length)
    assert.ok(s.spikes.length <= 2)
    assert.ok(s.columns.length > 0 && s.gap > 0)
    for (const c of s.columns) {
      let y = 0
      for (const p of c.pieces) {
        assert.equal(p.y, y)
        y += p.h
        shapes.add(p.shape)
        colors.add(p.color)
      }
      for (const sp of s.spikes) assert.ok(c.x + c.w / 2 < sp.x || c.x - c.w / 2 > sp.x + sp.w)
    }
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2])
  assert.equal(shapes.size, SHAPES.length)
  assert.equal(colors.size, COLORS.length)
}

// 落在食物上切碎
{
  const r = createRun(7)
  const col = currentSegment(r).columns[0]
  Object.assign(r.knife, { x: col.x - 10, y: columnTop(col) + 40, vy: 0, grounded: false, jumps: 2 })
  slam(r)
  run(r, 0.6)
  assert.ok(col.pieces.every((p) => p.cut))
  assert.equal(r.cutCount, col.pieces.length)
  assert.equal(r.lastCombo, col.pieces.length)
  assert.equal(r.events.filter((e) => e.type === 'cut').length, col.pieces.length)
  assert.ok(r.score > 0)

  // 存档
  const loaded = deserialize(serialize({ meta: createMeta(), run: r }))
  assert.equal(loaded.run.score, r.score)
  assert.equal(loaded.run.cutCount, r.cutCount)
  assert.equal(loaded.meta.bestScore, r.score)
  assert.ok(currentSegment(loaded.run).columns[0].pieces.every((p) => p.cut))
  const old = JSON.parse(serialize({ meta: createMeta(), run: r }))
  old.run.cut[0] = 1
  const legacy = currentSegment(deserialize(JSON.stringify(old)).run).columns[0].pieces
  assert.ok(legacy.at(-1).cut && !legacy[0].cut)
}

// 在一列食物中间开始下落：只切下方，上方保持原样
for (const useSlam of [false, true]) {
  const r = createRun(7)
  const col = currentSegment(r).columns[0]
  const top = columnTop(col)
  const y = col.pieces[2].y
  Object.assign(r.knife, { x: col.x, y, vy: 0, grounded: false, jumps: 1 })
  if (useSlam) slam(r)
  run(r, 0.6)
  const expected = col.pieces.map((_, i) => i < 2)
  assert.deepEqual(col.pieces.map((p) => p.cut), expected)
  assert.equal(columnTop(col), top)
  const loaded = deserialize(serialize({ meta: createMeta(), run: r }))
  assert.deepEqual(currentSegment(loaded.run).columns[0].pieces.map((p) => p.cut), expected)
}

// 碰刺
{
  let seed = 0
  while (!makeSegment(seed, 0, 0).spikes.length) seed++
  const r = createRun(seed)
  const seg = currentSegment(r)
  r.score = 500
  r.knife.x = seg.spikes[0].x + 10
  step(r, 1 / 60)
  assert.equal(r.score, 500 - MAX_PENALTY)
  assert.equal(r.events.at(-1).reason, 'spike')
  run(r, 0.71)
  assert.ok(Math.abs(r.knife.x - (seg.startX + START_OFFSET)) < 20)
}

// 掉进虚空与进入下一段
{
  const r = createRun(3)
  const seg = currentSegment(r)
  r.score = 50
  Object.assign(r.knife, { x: seg.endX + 30, y: 10, vy: 0, grounded: false, slamming: true })
  run(r, 0.5)
  assert.equal(r.events.find((e) => e.type === 'fail').reason, 'void')
  assert.equal(r.score, 0)
  restartSegment(r)
  r.knife.x = seg.endX - 10
  jump(r)
  run(r, 0.3)
  jump(r)
  run(r, 1.2)
  assert.equal(r.seg, 1)
  const loaded = deserialize(serialize({ meta: createMeta(), run: r }))
  assert.equal(loaded.run.seg, 1)
  assert.equal(currentSegment(loaded.run).startX, currentSegment(r).startX)
}

assert.equal(deserialize('oops').run, null)
console.log('slice knife tests passed')
