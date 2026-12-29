import assert from 'node:assert/strict'
import {
  applyMove,
  canMove,
  DIFFICULTIES,
  initialPegs,
  isSolved,
  isValidSave,
  openingMinimum,
  solve,
} from './hanoi.js'

for (const spec of Object.values(DIFFICULTIES)) {
  for (const diskCount of [4, 6, 10]) {
    const start = initialPegs(spec.pegCount, diskCount)
    const path = solve(start)
    assert.ok(path && path.length > 0, `${spec.id} ${diskCount} should have a solution`)
    assert.equal(path.length, openingMinimum(spec.pegCount, diskCount))

    let pegs = start
    for (const [from, to] of path) {
      assert.equal(canMove(pegs, from, to), true)
      pegs = applyMove(pegs, from, to)
    }
    assert.equal(isSolved(pegs), true)
    if (spec.pegCount === 3) assert.equal(path.length, 2 ** diskCount - 1)
  }
}

const mid = applyMove(initialPegs(5, 10), 0, 1)
const midPath = solve(mid)
assert.ok(midPath.length > 0)
let cursor = mid
for (const [from, to] of midPath) cursor = applyMove(cursor, from, to)
assert.equal(isSolved(cursor), true)

assert.equal(
  isValidSave({
    difficulty: 'hard',
    pegCount: 3,
    diskCount: 6,
    moves: 1,
    pegs: [[6, 5, 4, 3, 2], [1], []],
  }),
  true,
)
assert.equal(
  isValidSave({
    difficulty: 'easy',
    pegCount: 5,
    diskCount: 10,
    moves: 0,
    pegs: [[10, 9, 8, 7, 6, 5, 4, 3, 2, 1], [], [], [], []],
  }),
  true,
)
assert.equal(isValidSave({ difficulty: 'hard', pegCount: 3, diskCount: 3, moves: 0, pegs: [[3, 2, 1], [], []] }), false)
assert.equal(isValidSave({ difficulty: 'hard', pegCount: 3, diskCount: 6, moves: 0, pegs: [[1], [], []] }), false)

console.log('hanoi tests passed')
