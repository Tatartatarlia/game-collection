import type { Difficulty } from '../types.ts';
import {
  GUARD_ROUNDS,
  MAX_BLACK,
  PAWN,
  SPAWN_EVERY,
  TARGET_ROUNDS,
  countBlack,
  destinations,
  findRook,
  isBlack,
  placeRanks,
  rankOf,
  resolveWave,
  rollWave,
  xy,
  type SiegeState,
} from './rules.ts';

const MISS: Record<Difficulty, number> = {
  easy: 0.5,
  normal: 0.15,
  hard: 0,
};

function manhattan(a: number, b: number) {
  const left = xy(a);
  const right = xy(b);
  return Math.abs(left.x - right.x) + Math.abs(left.y - right.y);
}

function aligned(a: number, b: number) {
  const left = xy(a);
  const right = xy(b);
  return left.x === right.x || left.y === right.y;
}

function shifted(cells: Uint8Array, from: number, to: number) {
  const next = cells.slice();
  next[to] = next[from] ?? 0;
  next[from] = 0;
  return next;
}

function pieceScore(cells: Uint8Array, index: number, rook: number) {
  const rank = rankOf(cells[index] ?? 0);
  const eaten = destinations(cells, rook).includes(index);
  if (rank === PAWN) {
    return (eaten ? -1000 : 0) + (aligned(index, rook) ? -200 : 0) - manhattan(index, rook);
  }
  const attacks = destinations(cells, index);
  let landings = 0;
  for (const landing of destinations(cells, rook)) {
    if (landing !== index && attacks.includes(landing)) landings += 1;
  }
  return (eaten ? -1000 : 0) + (attacks.includes(rook) ? 80 : 0) + landings * 15 - manhattan(index, rook);
}

function stepBlack(cells: Uint8Array, difficulty: Difficulty, round: number, rng: () => number) {
  const rook = findRook(cells);
  if (rook < 0) return true;
  const pieces: number[] = [];
  for (let i = 0; i < cells.length; i += 1) {
    if (isBlack(cells[i] ?? 0)) pieces.push(i);
  }
  if (pieces.length === 0) return false;
  const miss = Math.min(0.85, MISS[difficulty] + (round < GUARD_ROUNDS ? 0.3 : 0));
  const capturers = pieces
    .filter((index) => destinations(cells, index).includes(rook))
    .sort((a, b) => manhattan(a, rook) - manhattan(b, rook));
  const threatened = new Set(destinations(cells, rook));
  const pressed = capturers.filter((index) => threatened.has(index));
  const taker = pressed[0] ?? (capturers.length > 0 && rng() >= miss ? capturers[0] : undefined);
  if (taker !== undefined) {
    cells[rook] = cells[taker] ?? 0;
    cells[taker] = 0;
    return true;
  }
  const improving: { index: number; to: number; gain: number }[] = [];
  for (const index of pieces) {
    const stay = pieceScore(cells, index, rook);
    for (const move of destinations(cells, index)) {
      if (move === rook) continue;
      const score = pieceScore(shifted(cells, index, move), move, rook);
      if (score > stay) improving.push({ index, to: move, gain: score - stay });
    }
  }
  if (improving.length > 0) {
    let bestGain = -Infinity;
    for (const option of improving) if (option.gain > bestGain) bestGain = option.gain;
    const best = improving.filter((option) => option.gain === bestGain);
    const pick = best[Math.floor(rng() * best.length)] ?? best[0];
    if (!pick) return false;
    cells[pick.to] = cells[pick.index] ?? 0;
    cells[pick.index] = 0;
    return false;
  }
  const fallback = capturers[0];
  if (fallback !== undefined) {
    cells[rook] = cells[fallback] ?? 0;
    cells[fallback] = 0;
    return true;
  }
  if (pieces.length !== 1) return false;
  const only = pieces[0];
  if (only === undefined) return false;
  const quiet: { to: number; score: number }[] = [];
  for (const move of destinations(cells, only)) {
    if (move === rook) continue;
    const next = shifted(cells, only, move);
    if (destinations(next, rook).includes(move)) continue;
    quiet.push({ to: move, score: pieceScore(next, move, rook) });
  }
  if (quiet.length === 0) return false;
  let bestScore = -Infinity;
  for (const option of quiet) if (option.score > bestScore) bestScore = option.score;
  const choices = quiet.filter((option) => option.score === bestScore);
  const step = choices[Math.floor(rng() * choices.length)] ?? choices[0];
  if (!step) return false;
  cells[step.to] = cells[only] ?? 0;
  cells[only] = 0;
  return false;
}

function deliver(cells: Uint8Array, incoming: readonly number[], round: number, difficulty: Difficulty, rng: () => number) {
  const room = MAX_BLACK[difficulty] - countBlack(cells);
  const wave = resolveWave(cells, incoming, rng);
  placeRanks(cells, wave.slice(0, Math.max(0, room)), round, rng);
  return rollWave(cells, round, difficulty, rng);
}

export function blackTurn(state: SiegeState, difficulty: Difficulty, rng: () => number): SiegeState {
  if (state.status !== 'playing') return state;
  const cells = state.cells.slice();
  const empty = countBlack(cells) === 0;
  if (!empty && (stepBlack(cells, difficulty, state.round, rng) || findRook(cells) < 0)) {
    return { ...state, cells, status: 'lose' };
  }
  const round = state.round + 1;
  if (round >= TARGET_ROUNDS) return { ...state, cells, round, status: 'win' };
  if (empty || state.untilSpawn <= 1) {
    const incoming = deliver(cells, state.incoming, round, difficulty, rng);
    return { ...state, cells, round, untilSpawn: SPAWN_EVERY, incoming, status: 'playing' };
  }
  return {
    ...state,
    cells,
    round,
    untilSpawn: state.untilSpawn - 1,
    incoming: resolveWave(cells, state.incoming, rng),
    status: 'playing',
  };
}
