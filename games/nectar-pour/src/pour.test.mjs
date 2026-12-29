import assert from 'node:assert/strict'
import {
  canPour,
  CAPACITY,
  createDeal,
  DIFFICULTIES,
  isSolved,
  isValidSave,
  legalMoves,
  pour,
  solve,
  solvedCups,
} from './pour.js'

assert.equal(canPour([[1, 1], [2], []], 0, 1), false)
assert.equal(canPour([[1, 1], [2], []], 0, 2), true)
assert.equal(canPour([[1, 2, 2], [2], []], 0, 1), true)

const poured = pour([[1, 2, 2], [2], []], 0, 1)
assert.deepEqual(poured, [[1], [2, 2, 2], []])

const capped = pour([[1, 2, 2, 2], [2, 2, 2], []], 0, 1)
assert.deepEqual(capped, [[1, 2, 2], [2, 2, 2, 2], []])

assert.equal(isSolved(solvedCups(3, 1)), true)
assert.equal(isSolved([[1, 1, 1, 1], [2, 2, 2], [2], []]), false)

const stuck = [[1, 2, 1, 2], [2, 1, 2, 1]]
assert.equal(legalMoves(stuck).length, 0)
assert.equal(solve(stuck), null)

for (const spec of Object.values(DIFFICULTIES)) {
  const start = createDeal(spec, seeded(spec.colorCount * 17))
  assert.equal(isSolved(start), false)
  assert.equal(start.length, spec.colorCount + spec.emptyCount)
  const counts = Array(spec.colorCount + 1).fill(0)
  for (const cup of start) {
    assert.ok(cup.length <= CAPACITY)
    for (const color of cup) counts[color] += 1
  }
  assert.ok(counts.slice(1).every((count) => count === CAPACITY))

  const path = solve(start, spec.id === 'hard' ? 400000 : 200000)
  assert.ok(Array.isArray(path) && path.length > 0, `${spec.id} should be solvable`)
  let cups = start
  for (const [from, to] of path) {
    assert.equal(canPour(cups, from, to), true)
    cups = pour(cups, from, to)
  }
  assert.equal(isSolved(cups), true)
}

assert.equal(
  isValidSave({
    difficulty: 'easy',
    start: [[1, 1, 1, 1], [2, 2, 2, 2], [3, 3, 3, 3], [4, 4, 4, 4], [], []],
    cups: [[1, 1, 1], [2, 2, 2, 2], [3, 3, 3, 3], [4, 4, 4, 4], [1], []],
    history: [],
    moves: 1,
  }),
  true,
)
assert.equal(isValidSave({ difficulty: 'easy', start: [[1]], cups: [[1]], history: [], moves: 0 }), false)

console.log('nectar pour tests passed')

function seeded(seed) {
  let value = seed
  return () => {
    value = (value * 16807) % 2147483647
    return (value - 1) / 2147483646
  }
}
