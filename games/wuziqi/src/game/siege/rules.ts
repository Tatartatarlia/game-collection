import type { Difficulty } from '../types.ts';

export const COLS = 7;
export const ROWS = 7;
export const CELLS = COLS * ROWS;
export const TARGET_ROUNDS = 255;
export const GUARD_ROUNDS = 25;

export const PAWN = 1;
export const ADVISOR = 2;
export const ELEPHANT = 3;
export const HORSE = 4;
export const CANNON = 5;
export const CHARIOT = 6;
export const GENERAL = 7;
export const BLACK_BIT = 8;

export const SCORE = [0, 8, 10, 15, 20, 20, 30, 100] as const;
export const PIECE_NAME = ['', '卒', '士', '象', '馬', '炮', '車', '将'] as const;

const ORTHO: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const DIAGONAL: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const HORSE_JUMPS: ReadonlyArray<readonly [number, number, number, number]> = [
  [1, 2, 0, 1],
  [1, -2, 0, -1],
  [-1, 2, 0, 1],
  [-1, -2, 0, -1],
  [2, 1, 1, 0],
  [2, -1, 1, 0],
  [-2, 1, -1, 0],
  [-2, -1, -1, 0],
];

export type SiegeStatus = 'playing' | 'win' | 'lose';

export type SiegeState = {
  cells: Uint8Array;
  round: number;
  score: number;
  sweepArmed: boolean;
  status: SiegeStatus;
  untilSpawn: number;
  incoming: number[];
};

export type RookPlay = {
  state: SiegeState;
  gained: number;
  swept: boolean;
  captured: number;
};

export function at(x: number, y: number) {
  return y * COLS + x;
}

export function xy(index: number) {
  return { x: index % COLS, y: (index / COLS) | 0 };
}

export function rankOf(cell: number) {
  return cell & 7;
}

export function isBlack(cell: number) {
  return (cell & BLACK_BIT) !== 0;
}

export function pack(rank: number, black: boolean) {
  return rank | (black ? BLACK_BIT : 0);
}

export function inside(x: number, y: number) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

function canLand(moverBlack: boolean, dest: number) {
  if (dest === 0) return true;
  return moverBlack ? !isBlack(dest) : isBlack(dest);
}

export function findRook(cells: ArrayLike<number>) {
  for (let i = 0; i < cells.length; i += 1) {
    if (cells[i] === CHARIOT) return i;
  }
  return -1;
}

export function isSiegeCells(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length !== CELLS) return false;
  let rooks = 0;
  for (const cell of value) {
    if (!Number.isInteger(cell) || cell < 0 || cell > BLACK_BIT + GENERAL) return false;
    if ((cell & ~(7 | BLACK_BIT)) !== 0) return false;
    if (cell === 0) continue;
    const rank = rankOf(cell);
    if (rank < PAWN || rank > GENERAL) return false;
    if (!isBlack(cell)) {
      if (rank !== CHARIOT) return false;
      rooks += 1;
    }
  }
  return rooks === 1;
}

export function createSiege(): SiegeState {
  const cells = new Uint8Array(CELLS);
  cells[at(3, 5)] = CHARIOT;
  cells[at(3, 1)] = pack(PAWN, true);
  cells[at(5, 1)] = pack(PAWN, true);
  cells[at(6, 1)] = pack(PAWN, true);
  return {
    cells,
    round: 0,
    score: 0,
    sweepArmed: false,
    status: 'playing',
    untilSpawn: SPAWN_EVERY,
    incoming: [PAWN, PAWN, PAWN],
  };
}

export function destinations(cells: ArrayLike<number>, from: number) {
  const cell = cells[from] ?? 0;
  if (cell === 0) return [];
  const rank = rankOf(cell);
  const black = isBlack(cell);
  const { x, y } = xy(from);
  const out: number[] = [];

  const push = (tx: number, ty: number) => {
    if (!inside(tx, ty)) return;
    const dest = cells[at(tx, ty)] ?? 0;
    if (canLand(black, dest)) out.push(at(tx, ty));
  };

  if (rank === PAWN || rank === GENERAL) {
    for (const [dx, dy] of ORTHO) push(x + dx, y + dy);
    return out;
  }

  if (rank === ADVISOR) {
    for (const [dx, dy] of DIAGONAL) push(x + dx, y + dy);
    return out;
  }

  if (rank === ELEPHANT) {
    for (const dx of [-2, 2]) {
      for (const dy of [-2, 2]) {
        const tx = x + dx;
        const ty = y + dy;
        if (!inside(tx, ty)) continue;
        const mid = at(x + dx / 2, y + dy / 2);
        if ((cells[mid] ?? 0) !== 0) continue;
        push(tx, ty);
      }
    }
    return out;
  }

  if (rank === HORSE) {
    for (const [dx, dy, lx, ly] of HORSE_JUMPS) {
      const legx = x + lx;
      const legy = y + ly;
      if (!inside(legx, legy) || (cells[at(legx, legy)] ?? 0) !== 0) continue;
      push(x + dx, y + dy);
    }
    return out;
  }

  if (rank === CHARIOT || rank === CANNON) {
    for (const [dx, dy] of ORTHO) slide(cells, x, y, dx, dy, black, rank === CANNON, out);
  }
  return out;
}

function slide(
  cells: ArrayLike<number>,
  x: number,
  y: number,
  dx: number,
  dy: number,
  black: boolean,
  cannon: boolean,
  out: number[],
) {
  let tx = x + dx;
  let ty = y + dy;
  if (!cannon) {
    while (inside(tx, ty)) {
      const index = at(tx, ty);
      const dest = cells[index] ?? 0;
      if (dest === 0) out.push(index);
      else {
        if (canLand(black, dest)) out.push(index);
        break;
      }
      tx += dx;
      ty += dy;
    }
    return;
  }
  while (inside(tx, ty) && (cells[at(tx, ty)] ?? 0) === 0) {
    out.push(at(tx, ty));
    tx += dx;
    ty += dy;
  }
  if (!inside(tx, ty)) return;
  tx += dx;
  ty += dy;
  while (inside(tx, ty) && (cells[at(tx, ty)] ?? 0) === 0) {
    tx += dx;
    ty += dy;
  }
  if (!inside(tx, ty)) return;
  const index = at(tx, ty);
  if (canLand(black, cells[index] ?? 0)) out.push(index);
}

export function rookTargets(cells: ArrayLike<number>) {
  const from = findRook(cells);
  if (from < 0) return [];
  return destinations(cells, from);
}

export function rookInDanger(cells: ArrayLike<number>) {
  const rook = findRook(cells);
  if (rook < 0) return false;
  for (let i = 0; i < cells.length; i += 1) {
    if (!isBlack(cells[i] ?? 0)) continue;
    if (destinations(cells, i).includes(rook)) return true;
  }
  return false;
}

export function playRook(state: SiegeState, to: number): RookPlay | null {
  if (state.status !== 'playing') return null;
  const from = findRook(state.cells);
  if (from < 0) return null;
  if (!destinations(state.cells, from).includes(to)) return null;
  const cells = state.cells.slice();
  let score = state.score;
  let arm = false;
  const landed = cells[to] ?? 0;
  if (landed) {
    score += SCORE[rankOf(landed)] ?? 0;
    if (rankOf(landed) === GENERAL) arm = true;
  }
  cells[from] = 0;
  cells[to] = CHARIOT;
  if (state.sweepArmed) {
    const { x, y } = xy(to);
    const clear = (index: number) => {
      if (index === to || cells[index] === 0) return;
      const piece = cells[index] ?? 0;
      score += SCORE[rankOf(piece)] ?? 0;
      if (rankOf(piece) === GENERAL) arm = true;
      cells[index] = 0;
    };
    for (let col = 0; col < COLS; col += 1) clear(at(col, y));
    for (let row = 0; row < ROWS; row += 1) clear(at(x, row));
  }
  return {
    state: { ...state, cells, score, sweepArmed: arm },
    gained: score - state.score,
    swept: state.sweepArmed,
    captured: landed ? rankOf(landed) : 0,
  };
}

export const SPAWN_EVERY = 3;

export const RANK_CAP = [0, 8, 5, 4, 3, 2, 2, 1] as const;

export const MAX_BLACK: Record<Difficulty, number> = {
  easy: 10,
  normal: 14,
  hard: 18,
};

const SPAWN_ROWS: ReadonlyArray<{ rank: number; weight: number; minRound: number }> = [
  { rank: PAWN, weight: 70, minRound: 0 },
  { rank: ADVISOR, weight: 36, minRound: 9 },
  { rank: ELEPHANT, weight: 28, minRound: 27 },
  { rank: HORSE, weight: 22, minRound: 48 },
  { rank: CANNON, weight: 18, minRound: 72 },
  { rank: CHARIOT, weight: 12, minRound: 102 },
  { rank: GENERAL, weight: 6, minRound: 138 },
];

function countRank(cells: ArrayLike<number>, rank: number) {
  let count = 0;
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i] ?? 0;
    if (isBlack(cell) && rankOf(cell) === rank) count += 1;
  }
  return count;
}

export function countBlack(cells: ArrayLike<number>) {
  let count = 0;
  for (let i = 0; i < cells.length; i += 1) if (isBlack(cells[i] ?? 0)) count += 1;
  return count;
}

function chebyshev(a: number, b: number) {
  const left = xy(a);
  const right = xy(b);
  return Math.max(Math.abs(left.x - right.x), Math.abs(left.y - right.y));
}

function rankShift(difficulty: Difficulty) {
  if (difficulty === 'easy') return 36;
  if (difficulty === 'hard') return -18;
  return 0;
}

export function isLowRank(rank: number) {
  return rank === PAWN;
}

function highChance(round: number, difficulty: Difficulty) {
  if (round < GUARD_ROUNDS) return 0;
  const delay = difficulty === 'easy' ? 70 : difficulty === 'hard' ? 0 : 30;
  return Math.min(0.8, Math.max(0, (round - GUARD_ROUNDS - delay) / 150));
}

function rankPool(cells: ArrayLike<number>, round: number, difficulty: Difficulty, chosen: readonly number[], high: boolean) {
  const extra = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const rank of chosen) extra[rank] = (extra[rank] ?? 0) + 1;
  const shift = rankShift(difficulty);
  const pool: { rank: number; weight: number }[] = [];
  for (const row of SPAWN_ROWS) {
    if (high ? isLowRank(row.rank) : !isLowRank(row.rank)) continue;
    const min = row.rank === PAWN ? 0 : Math.max(0, row.minRound + shift);
    if (round < min) continue;
    if (round < GUARD_ROUNDS && !isLowRank(row.rank)) continue;
    const have = countRank(cells, row.rank) + (extra[row.rank] ?? 0);
    if (have >= (RANK_CAP[row.rank] ?? 0)) continue;
    pool.push(row);
  }
  return pool;
}

function pickFrom(pool: readonly { rank: number; weight: number }[], rng: () => number) {
  if (pool.length === 0) return null;
  let total = 0;
  for (const row of pool) total += row.weight;
  let roll = rng() * total;
  for (const row of pool) {
    roll -= row.weight;
    if (roll < 0) return row.rank;
  }
  return pool[pool.length - 1]?.rank ?? null;
}

function fillWave(cells: ArrayLike<number>, round: number, difficulty: Difficulty, count: number, high: boolean, rng: () => number) {
  const chosen: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const rank = pickFrom(rankPool(cells, round, difficulty, chosen, high), rng);
    if (rank === null) break;
    chosen.push(rank);
  }
  return chosen;
}

function overflowWave(cells: ArrayLike<number>, rng: () => number) {
  const count = 1 + Math.floor(rng() * 3);
  const chosen: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const pool = SPAWN_ROWS.filter((row) => {
      if (isLowRank(row.rank)) return false;
      const extra = chosen.reduce((sum, rank) => sum + (rank === row.rank ? 1 : 0), 0);
      return countRank(cells, row.rank) + extra < (RANK_CAP[row.rank] ?? 0);
    });
    const rank = pickFrom(pool, rng);
    if (rank === null) break;
    chosen.push(rank);
  }
  return chosen;
}

export function resolveWave(cells: ArrayLike<number>, incoming: readonly number[], rng: () => number) {
  const pawnsOnly = incoming.length > 0 && incoming.every((rank) => isLowRank(rank));
  if (!pawnsOnly || countRank(cells, PAWN) < (RANK_CAP[PAWN] ?? 0)) return incoming.slice();
  const overflow = overflowWave(cells, rng);
  return overflow.length > 0 ? overflow : incoming.slice();
}

export function rollWave(cells: ArrayLike<number>, round: number, difficulty: Difficulty, rng: () => number) {
  const chance = highChance(round, difficulty);
  const highReady = rankPool(cells, round, difficulty, [], true).length > 0;
  const wantHigh = chance > 0 && highReady && rng() < chance;
  if (wantHigh) {
    const count = 1 + Math.floor(rng() * 3);
    const wave = fillWave(cells, round, difficulty, count, true, rng);
    if (wave.length > 0) return wave;
  }
  const lows = fillWave(cells, round, difficulty, 3, false, rng);
  if (lows.length > 0) return lows;
  if (highReady) {
    const count = 1 + Math.floor(rng() * 3);
    const wave = fillWave(cells, round, difficulty, count, true, rng);
    if (wave.length > 0) return wave;
  }
  const overflow = overflowWave(cells, rng);
  return overflow.length > 0 ? overflow : [PAWN, PAWN, PAWN];
}

export function placeRanks(cells: Uint8Array, ranks: readonly number[], round: number, rng: () => number) {
  const rook = findRook(cells);
  for (const rank of ranks) {
    if (countBlack(cells) >= CELLS - 1) return;
    if (countRank(cells, rank) >= (RANK_CAP[rank] ?? 0)) continue;
    const minDist = round < GUARD_ROUNDS ? 3 : 2;
    const spots: number[] = [];
    for (let i = 0; i < cells.length; i += 1) {
      if (cells[i] !== 0) continue;
      if (rook >= 0 && chebyshev(i, rook) < minDist) continue;
      spots.push(i);
    }
    const choices = spots.length > 0 ? spots : emptyCells(cells);
    if (choices.length === 0) return;
    let best = -1;
    for (const spot of choices) {
      const dist = rook < 0 ? 0 : chebyshev(spot, rook);
      if (dist > best) best = dist;
    }
    const far = choices.filter((spot) => (rook < 0 ? 0 : chebyshev(spot, rook)) >= best - 1);
    const spot = far[Math.floor(rng() * far.length)] ?? choices[0];
    if (spot === undefined) return;
    cells[spot] = pack(rank, true);
  }
}

export function addReinforcements(cells: Uint8Array, round: number, difficulty: Difficulty, rng: () => number) {
  const room = MAX_BLACK[difficulty] - countBlack(cells);
  if (room <= 0) return;
  const wave = rollWave(cells, round, difficulty, rng).slice(0, room);
  placeRanks(cells, wave, round, rng);
}

function emptyCells(cells: Uint8Array) {
  const spots: number[] = [];
  for (let i = 0; i < cells.length; i += 1) if (cells[i] === 0) spots.push(i);
  return spots;
}
