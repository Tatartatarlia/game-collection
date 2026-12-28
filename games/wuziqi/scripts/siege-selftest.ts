import { blackTurn } from '../src/game/siege/ai.ts';
import {
  ADVISOR,
  CANNON,
  CELLS,
  CHARIOT,
  ELEPHANT,
  GENERAL,
  HORSE,
  MAX_BLACK,
  PAWN,
  RANK_CAP,
  TARGET_ROUNDS,
  addReinforcements,
  at,
  countBlack,
  createSiege,
  destinations,
  findRook,
  isBlack,
  isLowRank,
  pack,
  playRook,
  rankOf,
  rollWave,
  rookTargets,
  type SiegeState,
} from '../src/game/siege/rules.ts';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function blank(rookX: number, rookY: number) {
  const cells = new Uint8Array(CELLS);
  cells[at(rookX, rookY)] = CHARIOT;
  return cells;
}

function stateOf(cells: Uint8Array, extra: Partial<SiegeState> = {}): SiegeState {
  return {
    cells,
    round: 40,
    score: 0,
    sweepArmed: false,
    status: 'playing',
    untilSpawn: 3,
    incoming: [PAWN, PAWN, PAWN],
    ...extra,
  };
}

function ranks(cells: Uint8Array) {
  const counts = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const cell of cells) {
    if (!isBlack(cell)) continue;
    counts[rankOf(cell)] += 1;
  }
  return counts;
}

const opening = createSiege();
assert(opening.round === 0 && opening.score === 0 && !opening.sweepArmed, '开局回合和分数');
assert(opening.cells[at(3, 5)] === CHARIOT, '红车在下方正中');
assert(opening.cells[at(3, 1)] === pack(PAWN, true), '正上方有卒');
assert(opening.cells[at(5, 1)] === pack(PAWN, true) && opening.cells[at(6, 1)] === pack(PAWN, true), '右侧还有两只卒');
assert(countBlack(opening.cells) === 3, '开局三只黑棋');
assert(opening.untilSpawn === 3 && opening.incoming.every((rank) => rank === PAWN), '开局预告下一波是三只卒');

const openingTargets = rookTargets(opening.cells);
assert(openingTargets.includes(at(3, 1)), '车能吃到同列的卒');
assert(!openingTargets.includes(at(3, 0)), '车不能跳过卒');
assert(openingTargets.includes(at(0, 5)) && openingTargets.includes(at(6, 5)), '车的这一行可以走到头');

const ate = playRook(opening, at(3, 1));
assert(ate !== null && ate.gained === 8 && ate.captured === PAWN && !ate.swept, '吃卒得 8 分');
assert(ate.state.cells[at(3, 1)] === CHARIOT && ate.state.cells[at(3, 5)] === 0, '车落到卒的位置');
assert(!ate.state.sweepArmed, '吃卒不会大杀四方');

const pawn = blank(3, 3);
pawn[at(3, 4)] = pack(PAWN, true);
assert(destinations(pawn, at(3, 4)).includes(at(3, 3)), '卒能上下左右吃到车');
assert(!destinations(pawn, at(3, 4)).includes(at(4, 5)), '卒不能斜着走');

const advisor = blank(3, 3);
advisor[at(2, 2)] = pack(ADVISOR, true);
assert(destinations(advisor, at(2, 2)).includes(at(3, 3)), '士斜着一格能吃到车');
assert(!destinations(advisor, at(2, 2)).includes(at(2, 3)), '士不能直着走');

const elephant = blank(3, 3);
elephant[at(1, 1)] = pack(ELEPHANT, true);
assert(destinations(elephant, at(1, 1)).includes(at(3, 3)), '象斜着两格能吃到车');
elephant[at(2, 2)] = pack(PAWN, true);
assert(!destinations(elephant, at(1, 1)).includes(at(3, 3)), '塞象眼就不能跳');

const horse = blank(3, 3);
horse[at(1, 2)] = pack(HORSE, true);
assert(destinations(horse, at(1, 2)).includes(at(3, 3)), '马走日能吃到车');
horse[at(2, 2)] = pack(PAWN, true);
assert(!destinations(horse, at(1, 2)).includes(at(3, 3)), '蹩马腿就不能跳');

const cannon = blank(4, 3);
cannon[at(0, 3)] = pack(CANNON, true);
assert(!destinations(cannon, at(0, 3)).includes(at(4, 3)), '炮没有炮架打不到车');
cannon[at(2, 3)] = pack(PAWN, true);
assert(destinations(cannon, at(0, 3)).includes(at(4, 3)), '隔一个子、前后有空格也能打到');
assert(!destinations(cannon, at(0, 3)).includes(at(2, 3)), '炮不能吃炮架');
cannon[at(3, 3)] = pack(ADVISOR, true);
assert(!destinations(cannon, at(0, 3)).includes(at(4, 3)), '炮只打翻过炮架后的第一枚棋');

const ally = new Uint8Array(CELLS);
ally[at(2, 2)] = pack(PAWN, true);
ally[at(3, 2)] = pack(PAWN, true);
assert(!destinations(ally, at(2, 2)).includes(at(3, 2)), '黑棋不互相吃');

const blockedChariot = blank(3, 3);
blockedChariot[at(3, 0)] = pack(CHARIOT, true);
blockedChariot[at(3, 1)] = pack(PAWN, true);
assert(!destinations(blockedChariot, at(3, 0)).includes(at(3, 3)), '黑车不能跳过棋子');
assert(!destinations(blockedChariot, at(3, 0)).includes(at(3, 1)), '黑车不吃己方');
const clearChariot = blank(3, 3);
clearChariot[at(3, 0)] = pack(CHARIOT, true);
assert(destinations(clearChariot, at(3, 0)).includes(at(3, 3)), '路上没子时黑车能吃到红车');

const general = blank(3, 5);
general[at(3, 4)] = pack(GENERAL, true);
general[at(1, 3)] = pack(PAWN, true);
general[at(4, 6)] = pack(PAWN, true);
const first = playRook(stateOf(general), at(3, 4));
assert(first !== null && first.captured === GENERAL && first.gained === 100 && first.state.sweepArmed, '吃将后下一手才大杀四方');
assert(first.state.cells[at(1, 3)] !== 0, '吃将的这一手不清行');
const second = playRook(first.state, at(3, 3));
assert(second !== null && second.swept && second.gained === 8, '下一手清掉落点这一行的卒');
assert(second.state.cells[at(1, 3)] === 0, '同行的卒被清掉');
assert(second.state.cells[at(4, 6)] !== 0, '不在落点行列上的棋还在');
assert(!second.state.sweepArmed, '这一手没有再吃到将');

const chain = blank(3, 5);
chain[at(3, 4)] = pack(GENERAL, true);
chain[at(5, 3)] = pack(GENERAL, true);
const armed = playRook(stateOf(chain), at(3, 4));
const swept = armed && playRook(armed.state, at(3, 3));
assert(swept !== null && swept.state.sweepArmed && swept.gained === 100, '大杀四方吃到将，再下一手还生效');

const scores: ReadonlyArray<readonly [number, number]> = [
  [PAWN, 8],
  [ADVISOR, 10],
  [ELEPHANT, 15],
  [HORSE, 20],
  [CANNON, 20],
  [CHARIOT, 30],
  [GENERAL, 100],
];
for (const [rank, score] of scores) {
  const cells = blank(0, 0);
  cells[at(1, 0)] = pack(rank, true);
  const played = playRook(stateOf(cells), at(1, 0));
  assert(played !== null && played.gained === score, `${rank} 的分数应为 ${score}`);
}

const hunted = stateOf(blank(3, 3));
hunted.cells[at(3, 4)] = pack(PAWN, true);
hunted.round = 30;
assert(blackTurn(hunted, 'hard', () => 0).status === 'lose', '困难难度一定吃掉能吃到的车');
assert(blackTurn(hunted, 'easy', () => 0).status === 'lose', '挨着红车、下一步会被吃时，卒直接吃车');
assert(findRook(blackTurn(hunted, 'normal', () => 0.99).cells) < 0, '普通难度大多会吃掉车');

const beside = stateOf(blank(3, 2), { round: 0 });
beside.cells[at(3, 1)] = pack(PAWN, true);
assert(blackTurn(beside, 'easy', () => 0).status === 'lose', '红车落在卒旁边时，卒吃车而不是躲开');

const crowd = stateOf(blank(3, 5), { round: 40 });
crowd.cells[at(0, 0)] = pack(PAWN, true);
crowd.cells[at(6, 0)] = pack(PAWN, true);
crowd.cells[at(0, 6)] = pack(PAWN, true);
const crowdBefore = Array.from(crowd.cells);
const crowdAfter = blackTurn(crowd, 'hard', () => 0);
let changed = 0;
for (let i = 0; i < crowdBefore.length; i += 1) if (crowdBefore[i] !== crowdAfter.cells[i]) changed += 1;
assert(crowdAfter.status === 'playing' && changed === 2, '黑方每回合只移动一枚棋');

const dodge = stateOf(blank(3, 5), { round: 40 });
dodge.cells[at(3, 1)] = pack(PAWN, true);
const dodged = blackTurn(dodge, 'hard', () => 0);
assert(
  dodged.cells[at(2, 1)] === pack(PAWN, true) || dodged.cells[at(4, 1)] === pack(PAWN, true),
  '卒会离开红车的行列',
);
assert(dodged.cells[at(3, 0)] === 0 && dodged.cells[at(3, 2)] === 0, '卒不会沿着红车的列继续走');

const lurking = stateOf(blank(3, 3), { round: 40 });
lurking.cells[at(1, 1)] = pack(ADVISOR, true);
const advised = blackTurn(lurking, 'hard', () => 0);
assert(advised.cells[at(2, 2)] === pack(ADVISOR, true), '士走到能斜线威胁红车、又不会被直接吃的位置');

const stalking = stateOf(blank(3, 3), { round: 40 });
stalking.cells[at(0, 0)] = pack(HORSE, true);
const horsed = blackTurn(stalking, 'hard', () => 0);
const horseAt = horsed.cells.indexOf(pack(HORSE, true));
assert(horseAt === at(1, 2) || horseAt === at(2, 1), '马走向能攻击红车落点、又不在红车直线上的格子');

const camp = stateOf(blank(3, 5), { round: 40 });
camp.cells[at(2, 4)] = pack(PAWN, true);
const camped = blackTurn(camp, 'easy', () => 0);
const campAt = camped.cells.indexOf(pack(PAWN, true));
assert(camped.status === 'playing' && campAt !== at(2, 4) && campAt >= 0, '只剩一个卒时不会站着结束回合');
assert(camped.cells[at(3, 4)] === 0 && camped.cells[at(2, 5)] === 0, '这个卒不会主动走到红车能吃的格子');

const touching = stateOf(blank(3, 3), { round: 40 });
touching.cells[at(2, 2)] = pack(ADVISOR, true);
assert(blackTurn(touching, 'easy', () => 0).status === 'lose', '只剩一个能吃车的棋时会吃车，不会空过');

const quiet = stateOf(blank(3, 3), { round: 1, untilSpawn: 2 });
quiet.cells[at(0, 0)] = pack(PAWN, true);
const stepped = blackTurn(quiet, 'normal', () => 0);
assert(stepped.status === 'playing' && stepped.round === 2 && countBlack(stepped.cells) === 1 && stepped.untilSpawn === 1, '没到补子回合不补子');
const spawned = blackTurn(stateOf(blank(3, 3), { round: 2, untilSpawn: 1 }), 'easy', () => 0);
assert(spawned.round === 3 && countBlack(spawned.cells) === 3 && ranks(spawned.cells)[PAWN] === 3, '低级棋一次补三只');
assert(spawned.untilSpawn === 3 && spawned.incoming.length === 3, '补完后倒计时重新计算');

const vacant = stateOf(blank(2, 2), { round: 8, untilSpawn: 2, incoming: [ADVISOR, PAWN, PAWN] });
const rushed = blackTurn(vacant, 'normal', () => 0);
assert(rushed.round === 9 && rushed.untilSpawn === 3 && countBlack(rushed.cells) === 3, '没有黑棋时立刻补子并刷新倒计时');
assert(ranks(rushed.cells)[ADVISOR] === 1 && ranks(rushed.cells)[PAWN] === 2, '立刻补上的是预告的那一批');

const due = stateOf(blank(3, 5), { round: 4, untilSpawn: 1 });
due.cells[at(0, 0)] = pack(PAWN, true);
const dueAfter = blackTurn(due, 'easy', () => 0);
assert(countBlack(dueAfter.cells) === 4 && dueAfter.untilSpawn === 3, '场上还有棋时，到点只补预告的一批');

function scripted(values: readonly number[]) {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)] ?? 0;
}
const one = rollWave(blank(3, 3), 200, 'hard', scripted([0.1, 0]));
const two = rollWave(blank(3, 3), 200, 'hard', scripted([0.1, 0.5, 0, 0]));
const three = rollWave(blank(3, 3), 200, 'hard', scripted([0.1, 0.99, 0, 0, 0]));
const low = rollWave(blank(3, 3), 10, 'easy', () => 0);
assert(one.length === 1 && two.length === 2 && three.length === 3, '高级棋一次补 1 到 3 枚');
assert([...one, ...two, ...three].every((rank) => !isLowRank(rank)), '士及以上一次补 1 到 3 枚，不会混进卒');
assert(low.length === 3 && low.every((rank) => rank === PAWN), '只有卒固定一次补 3 枚');

const capped = blank(3, 6);
for (let i = 0, placed = 0; i < capped.length && placed < 8; i += 1) {
  if (capped[i] !== 0) continue;
  capped[i] = pack(PAWN, true);
  placed += 1;
}
const held = rollWave(capped, 6, 'hard', () => 0);
assert(held.length >= 1 && held.length <= 3 && held.every((rank) => rank >= ADVISOR), '卒到上限时改为补其他棋子');

const parked = stateOf(capped.slice(), { round: 5, untilSpawn: 3, incoming: [PAWN, PAWN, PAWN] });
const swapped = blackTurn(parked, 'hard', () => 0);
assert(swapped.untilSpawn === 2 && ranks(swapped.cells)[PAWN] === 8, '还没到补子回合时先不落子');
assert(swapped.incoming.every((rank) => rank >= ADVISOR), '待补的卒在卒满员时会改成其他棋子');

const refreshing = stateOf(capped.slice(), { round: 5, untilSpawn: 1, incoming: [PAWN, PAWN, PAWN] });
const refreshed = blackTurn(refreshing, 'hard', () => 0);
assert(refreshed.status === 'playing' && ranks(refreshed.cells)[PAWN] === 8, '满员的卒不会再被放上来');
assert(ranks(refreshed.cells).slice(ADVISOR).some((count) => count > 0), '这波补子改为落下其他棋子');
assert(refreshed.incoming.every((rank) => rank >= ADVISOR), '补完后的预告也不是卒');
const opened = rollWave(capped, 80, 'hard', scripted([0.9, 0, 0]));
assert(
  opened.length >= 1 && opened.length <= 3 && opened.every((rank) => rank >= ADVISOR),
  '卒满员后改为补士及以上',
);

const early = blank(3, 3);
for (let i = 0; i < 2; i += 1) addReinforcements(early, 12, 'easy', () => 0.2);
assert(ranks(early)[PAWN] === 6 && ranks(early).slice(ADVISOR).every((count) => count === 0), '保护期内卒未满时只补卒');
for (let i = 0; i < 6; i += 1) addReinforcements(early, 12, 'easy', () => 0.2);
assert(ranks(early)[PAWN] === RANK_CAP[PAWN], '卒不会超过上限');
assert(ranks(early).slice(ADVISOR).some((count) => count > 0), '卒到上限后，保护期内也会补其他棋子');

const late = blank(0, 6);
let cursor = 0;
for (const rank of [GENERAL, CHARIOT, CHARIOT, CANNON, CANNON, HORSE, HORSE, HORSE, ELEPHANT, ELEPHANT, ELEPHANT, ELEPHANT]) {
  late[cursor] = pack(rank, true);
  cursor += 1;
}
const before = ranks(late);
addReinforcements(late, 200, 'hard', () => 0.4);
addReinforcements(late, 200, 'hard', () => 0.9);
const after = ranks(late);
assert(after[GENERAL] === before[GENERAL] && after[GENERAL] <= RANK_CAP[GENERAL], '将同时最多一只');
assert(after[CHARIOT] === RANK_CAP[CHARIOT] && after[CANNON] === RANK_CAP[CANNON], '车和炮的数量封顶');
assert(after[HORSE] === RANK_CAP[HORSE] && after[ELEPHANT] === RANK_CAP[ELEPHANT], '马和象的数量封顶');
assert(after[PAWN] + after[ADVISOR] > before[PAWN] + before[ADVISOR], '高级棋满员后仍会补低级棋');
assert(countBlack(late) <= MAX_BLACK.hard, '黑棋总数有上限');

const finishing = stateOf(blank(3, 3), { round: TARGET_ROUNDS - 1 });
const cleared = blackTurn(finishing, 'hard', () => 0);
assert(cleared.status === 'win' && cleared.round === TARGET_ROUNDS && countBlack(cleared.cells) === 0, '坚持 255 回合通关，不再补子');

let live = createSiege();
for (let turn = 0; turn < 36 && live.status === 'playing'; turn += 1) {
  const targets = rookTargets(live.cells);
  const to = targets[turn % targets.length];
  assert(to !== undefined, '车总能走动');
  const played = playRook(live, to);
  assert(played !== null, '走子合法');
  live = blackTurn(played.state, 'normal', () => 0.2);
  let reds = 0;
  for (const cell of live.cells) if (cell === CHARIOT) reds += 1;
  assert(reds === (live.status === 'lose' ? 0 : 1), '红方始终只有一辆车');
  assert(ranks(live.cells)[GENERAL] <= 1, '模拟对局里将不超过一只');
}

console.log('siege selftest ok');
