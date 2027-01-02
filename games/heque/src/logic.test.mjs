import assert from 'node:assert/strict'
import {
  KIND_MAP,
  ROUND_COUNTS,
  SAVE_KEY,
  TILE_KINDS,
  clickTile,
  completingKinds,
  createNewGame,
  findAutoMatch,
  findDrawMove,
  isTileLit,
  isWon,
  meldType,
  parseSavedState,
  pickMeld,
  pickRoundCount,
  remainingTiles,
  resetSameLayout,
  resolveMatches,
  serializeState,
  useDiscard,
  useDraw,
  useShuffle,
} from './logic.js'

function seeded(seed = 1) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function totalByKind(state) {
  const counts = {}
  for (const t of [...state.board, ...state.hand, ...state.discard]) {
    counts[t.kind] = (counts[t.kind] || 0) + 1
  }
  return counts
}

// 校验牌面只由互不干扰的牌组组成：
// 同一花色里要么是一段连续的 3 个数字（每种张数相同），要么是孤立的 3 张刻子，
// 牌组之间至少隔一个没出现的数字；字牌只能 3 张一组。
function assertSafeCounts(counts, label) {
  for (const suit of ['wan', 'tong', 'tiao']) {
    const ranks = []
    for (let r = 1; r <= 9; r += 1) ranks.push(counts[`${suit}${r}`] || 0)
    let i = 0
    while (i < 9) {
      if (!ranks[i]) {
        i += 1
        continue
      }
      let j = i
      while (j < 9 && ranks[j]) j += 1
      const run = ranks.slice(i, j)
      if (run.length === 1) {
        assert.equal(run[0], 3, `${label} ${suit} 孤立数字牌应为 3 张刻子`)
      } else if (run.length === 3) {
        assert.ok(run.every((n) => n === run[0]), `${label} ${suit} 顺子组三种牌张数应相同`)
        assert.ok(run[0] >= 1 && run[0] <= 4, `${label} ${suit} 顺子组张数应合法`)
      } else {
        assert.fail(`${label} ${suit} 牌组不合法: ${run.join(',')}`)
      }
      i = j
    }
  }
  for (const h of ['east', 'south', 'west', 'north', 'zhong', 'fa', 'bai']) {
    const n = counts[h] || 0
    assert.ok(n === 0 || n === 3, `${label} 字牌 ${h} 应为 0 或 3 张`)
  }
}

// 基础数据
assert.equal(TILE_KINDS.length, 34)
assert.equal(TILE_KINDS.filter((k) => k.suit === 'honor').length, 7)
assert.equal(SAVE_KEY, 'heque-save-v1')
assert.equal(pickRoundCount(() => 0), ROUND_COUNTS[0])
{
  const picked = pickRoundCount(() => 0.3, ROUND_COUNTS[0])
  assert.ok(ROUND_COUNTS.includes(picked))
  assert.notEqual(picked, ROUND_COUNTS[0])
}

// 配对规则
assert.equal(meldType(['wan1', 'wan2', 'wan3']), 'sequence')
assert.equal(meldType(['wan3', 'wan1', 'wan2']), 'sequence')
assert.equal(meldType(['tong7', 'tong8', 'tong9']), 'sequence')
assert.equal(meldType(['wan1', 'tong2', 'tiao3']), null, '顺牌必须同花色')
assert.equal(meldType(['wan8', 'wan9', 'wan1']), null, '不允许 8-9-1 循环')
assert.equal(meldType(['wan1', 'wan1', 'wan1']), 'triplet')
assert.equal(meldType(['wan1', 'tong1', 'tiao1']), null, '不同花色同数字不算刻牌')
assert.equal(meldType(['east', 'east', 'east']), 'triplet')
assert.equal(meldType(['east', 'south', 'west']), null, '字牌不能顺牌')
assert.equal(meldType(['zhong', 'zhong', 'fa']), null)

// 摸牌候选
assert.deepEqual(completingKinds('wan1', 'wan2'), ['wan3'])
assert.deepEqual(completingKinds('wan1', 'wan3'), ['wan2'])
assert.deepEqual(completingKinds('wan2', 'wan3'), ['wan1', 'wan4'])
assert.deepEqual(completingKinds('wan8', 'wan9'), ['wan7'])
assert.deepEqual(completingKinds('wan1', 'wan1'), ['wan1'])
assert.deepEqual(completingKinds('nan', 'nan'), [])
assert.deepEqual(completingKinds('east', 'east'), ['east'])
assert.deepEqual(completingKinds('wan1', 'tong2'), [])

// 手牌自动配对：按手牌顺序优先
assert.deepEqual(findAutoMatch([{ id: 'a', kind: 'east' }, { id: 'b', kind: 'east' }, { id: 'c', kind: 'east' }]).type, 'triplet')
const resolved = resolveMatches([
  { id: 'a', kind: 'wan1' },
  { id: 'b', kind: 'wan2' },
  { id: 'c', kind: 'wan3' },
  { id: 'd', kind: 'east' },
  { id: 'e', kind: 'east' },
  { id: 'f', kind: 'east' },
])
assert.equal(resolved.matches.length, 2)
assert.equal(resolved.matches[0].type, 'sequence')
assert.equal(resolved.matches[1].type, 'triplet')
assert.equal(resolved.hand.length, 0)

// 生成牌局：数量、每种最多 4 张、牌面数量合法、可全部消除
for (const count of ROUND_COUNTS) {
  for (let seed = 1; seed <= 4; seed += 1) {
    const rng = seeded(seed * 97 + count)
    const game = createNewGame({ count, rng })
    assert.equal(game.board.length, count)
    assert.equal(game.total, count)
    assert.equal(remainingTiles(game), count)
    const counts = totalByKind(game)
    for (const n of Object.values(counts)) assert.ok(n <= 4, '每种牌最多 4 张')
    assertSafeCounts(counts, `count=${count} seed=${seed}`)
    assert.ok(Object.keys(counts).length < TILE_KINDS.length, '每局只使用部分牌种')
    assert.deepEqual(game.items, { discard: true, shuffle: true, draw: true })
    assert.ok(game.board.some((t) => isTileLit(game.board, t)), '初始应有亮起的牌')
    assert.ok(game.board.some((t) => !isTileLit(game.board, t)), '初始应有被压住的暗牌')
    // 按生成时的解法依次点击，应能清空且手牌不超过 7
    let state = game
    let matches = 0
    for (const id of game.solution) {
      const r = clickTile(state, 'board', id)
      assert.equal(r.ok, true, r.error)
      assert.ok(r.state.hand.length <= 7)
      matches += r.matches.length
      state = r.state
    }
    assert.equal(isWon(state), true, `count=${count} seed=${seed} 应可清空`)
    assert.equal(matches, count / 3)
  }
}

// 牌面生成函数遵守 4 张上限
{
  const used = {}
  const rng = seeded(7)
  for (let i = 0; i < 20; i += 1) {
    const meld = pickMeld(used, rng)
    assert.ok(meld)
    for (const k of meld) used[k] = (used[k] || 0) + 1
  }
  for (const n of Object.values(used)) assert.ok(n <= 4)
}

// 点击暗牌无效，点击亮牌进入手牌
{
  const game = createNewGame({ count: 30, rng: seeded(3) })
  const dim = game.board.find((t) => !isTileLit(game.board, t))
  assert.ok(dim, '应有暗牌')
  assert.equal(clickTile(game, 'board', dim.id).ok, false)
  const lit = game.board.find((t) => isTileLit(game.board, t))
  const r = clickTile(game, 'board', lit.id)
  assert.equal(r.ok, true)
  assert.equal(r.state.hand.length, 1)
  assert.equal(remainingTiles(r.state), 30, '剩余数量包含手牌区')
  assert.equal(r.state.board.length, 29)
}

// 手牌上限 7：满 7 张且无配对时不能再点
{
  const base = createNewGame({ count: 30, rng: seeded(5) })
  const lit = base.board.filter((t) => isTileLit(base.board, t))
  const next = {
    ...base,
    hand: [
      { id: 'h1', kind: 'wan1' },
      { id: 'h2', kind: 'tiao2' },
      { id: 'h3', kind: 'tong3' },
      { id: 'h4', kind: 'east' },
      { id: 'h5', kind: 'south' },
      { id: 'h6', kind: 'west' },
      { id: 'h7', kind: 'zhong' },
    ],
    solution: null,
  }
  assert.equal(findAutoMatch(next.hand), null)
  assert.equal(clickTile(next, 'board', lit[0].id).ok, false)
}

// 舍牌：全部手牌移入舍牌区，舍牌区的牌可以再点回手牌，每局一次
{
  const game = createNewGame({ count: 30, rng: seeded(11) })
  let r = clickTile(game, 'board', game.board.find((t) => isTileLit(game.board, t)).id)
  let state = r.state
  const handKind = state.hand[0].kind
  const used = useDiscard(state)
  assert.equal(used.ok, true)
  assert.equal(used.state.hand.length, 0)
  assert.equal(used.state.discard.length, 1)
  assert.equal(used.state.items.discard, false)
  assert.equal(useDiscard(used.state).ok, false, '舍牌只能用一次')
  state = used.state
  const back = clickTile(state, 'discard', state.discard[0].id)
  assert.equal(back.ok, true)
  assert.equal(back.state.hand.length, 1)
  assert.equal(back.state.hand[0].kind, handKind)
  assert.equal(back.state.discard.length, 0)
}

// 摸牌：顺牌、刻牌、字牌；无视明暗限制取牌
{
  // 顺牌：1万 2万 摸 3万
  let state = createNewGame({ count: 33, rng: seeded(21) })
  state.hand = [
    { id: 'a', kind: 'wan1' },
    { id: 'b', kind: 'wan2' },
  ]
  state.solution = null
  // 在牌桌里放一张被压住的 3万
  state.board[0].kind = 'wan3'
  state.board[0].layer = 0
  state.board[1] = { ...state.board[1], kind: 'wan3', layer: 1, x: state.board[0].x, y: state.board[0].y }
  const move = findDrawMove(state)
  assert.ok(move)
  const r = useDraw(state)
  assert.equal(r.ok, true)
  assert.equal(r.matches.length, 1)
  assert.equal(r.matches[0].type, 'sequence')
  assert.equal(r.state.hand.length, 0)
  assert.equal(r.state.items.draw, false)
  assert.equal(useDraw(r.state).ok, false, '摸牌只能用一次')
}
{
  // 刻牌：字牌 南 南 摸 南
  let state = createNewGame({ count: 33, rng: seeded(22) })
  state.hand = [
    { id: 'a', kind: 'south' },
    { id: 'b', kind: 'south' },
  ]
  state.board[2].kind = 'south'
  state.solution = null
  const r = useDraw(state)
  assert.equal(r.ok, true)
  assert.equal(r.matches[0].type, 'triplet')
}
{
  // 没有可补的牌时，摸牌按钮不可用
  const state = createNewGame({ count: 30, rng: seeded(23) })
  state.hand = [
    { id: 'a', kind: 'wan1' },
    { id: 'b', kind: 'tiao2' },
  ]
  state.solution = null
  for (const t of state.board) t.kind = 'east'
  assert.equal(findDrawMove(state), null)
  assert.equal(useDraw(state).ok, false)
}

// 洗牌：打乱剩余牌面、保持堆叠与数量、手牌为空时可解
{
  const usedBefore = createNewGame({ count: 45, rng: seeded(31) })
  let state = usedBefore
  for (let i = 0; i < 3; i += 1) {
    const lit = state.board.find((t) => isTileLit(state.board, t))
    const r = clickTile(state, 'board', lit.id)
    if (!r.ok) break
    state = r.state
  }
  // 让手牌清空，便于验证洗牌后的牌桌可解
  state = { ...state, hand: [], solution: null }
  const beforeKinds = state.board.map((t) => t.kind).join(',')
  const r = useShuffle(state, seeded(32))
  assert.equal(r.ok, true, r.error)
  assert.equal(r.state.board.length, state.board.length)
  assert.equal(r.state.items.shuffle, false)
  assert.equal(useShuffle(r.state).ok, false, '洗牌只能用一次')
  assert.deepEqual(
    r.state.board.map((t) => [t.id, t.x, t.y, t.layer]),
    state.board.map((t) => [t.id, t.x, t.y, t.layer]),
    '堆叠位置保持不变',
  )
  assert.notEqual(r.state.board.map((t) => t.kind).join(','), beforeKinds, '牌面应被打乱')
  const counts = {}
  for (const t of r.state.board) counts[t.kind] = (counts[t.kind] || 0) + 1
  for (const n of Object.values(counts)) assert.ok(n <= 4)
  assertSafeCounts(counts, '洗牌后')
  assert.ok(r.state.solution, '无固定牌时洗牌应给出可解顺序')
  let sim = r.state
  for (const id of r.state.solution) {
    const step = clickTile(sim, 'board', id)
    assert.equal(step.ok, true)
    sim = step.state
  }
  assert.equal(isWon(sim), true, '洗牌后应能全部消除')
}

// 洗牌也兼容手牌区 / 舍牌区已有牌的情况
{
  const game = createNewGame({ count: 21, rng: seeded(41) })
  const lit = game.board.filter((t) => isTileLit(game.board, t))
  const first = clickTile(game, 'board', lit[0].id).state
  const second = clickTile(first, 'board', lit[1].id).state
  const discarded = useDiscard(second).state
  const r = useShuffle(discarded, seeded(42))
  assert.equal(r.ok, true, r.error)
  assert.equal(remainingTiles(r.state), remainingTiles(discarded))
  assert.equal(r.state.hand.length, 0)
  assert.equal(r.state.discard.length, discarded.discard.length)
  assert.deepEqual(r.state.discard, discarded.discard)
  const counts = totalByKind(r.state)
  for (const n of Object.values(counts)) assert.ok(n <= 4)
  assertSafeCounts(counts, '带固定牌洗牌后')
}

// 重置为同一初始布局
{
  const game = createNewGame({ count: 30, rng: seeded(51) })
  let state = clickTile(game, 'board', game.board.find((t) => isTileLit(game.board, t)).id).state
  state = useDiscard(state).state
  const reset = resetSameLayout(state)
  assert.deepEqual(reset.board, game.initial)
  assert.equal(reset.hand.length, 0)
  assert.equal(reset.discard.length, 0)
  assert.deepEqual(reset.items, { discard: true, shuffle: true, draw: true })
  assert.equal(reset.total, game.total)
}

// 存档序列化与读取
{
  const game = createNewGame({ count: 30, rng: seeded(61) })
  let state = clickTile(game, 'board', game.board.find((t) => isTileLit(game.board, t)).id).state
  state = useDiscard(state).state
  const raw = serializeState(state)
  const loaded = parseSavedState(raw)
  assert.ok(loaded)
  assert.equal(remainingTiles(loaded), remainingTiles(state))
  assert.equal(loaded.hand.length, 0)
  assert.equal(loaded.discard.length, 1)
  assert.deepEqual(loaded.items, state.items)
  assert.deepEqual(loaded.board, state.board)
  assert.equal(parseSavedState('not json'), null)
  assert.equal(parseSavedState(JSON.stringify({ version: 2 })), null)
  assert.equal(
    parseSavedState(JSON.stringify({ ...JSON.parse(raw), board: [{ id: 'x', kind: 'bad', x: 0, y: 0, layer: 0 }] })),
    null,
  )
  assert.ok(KIND_MAP.wan1)
}

console.log('heque logic tests passed')
