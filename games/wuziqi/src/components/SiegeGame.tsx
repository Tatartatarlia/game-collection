import { useEffect, useRef, useState } from 'react';
import { blackTurn } from '../game/siege/ai.ts';
import {
  GUARD_ROUNDS,
  PIECE_NAME,
  SPAWN_EVERY,
  TARGET_ROUNDS,
  countBlack,
  playRook,
  resolveWave,
  rollWave,
  rookInDanger,
  rookTargets,
  type SiegeState,
} from '../game/siege/rules.ts';
import { loadSiegeBest, storeSiegeBest, writeSave, type SiegeCheckpoint, type SiegeSave } from '../game/storage.ts';
import type { Difficulty } from '../game/types.ts';
import { Portrait } from './Portrait.tsx';
import { SiegeBoard } from './SiegeBoard.tsx';

const LEVEL_LABEL: Record<Difficulty, string> = {
  easy: '简单',
  normal: '普通',
  hard: '困难',
};

type SiegeGameProps = {
  launch: SiegeSave;
  hint: string;
  onHome: () => void;
  onFinish: (result: 'win' | 'lose', difficulty: Difficulty) => void;
};

function savedWave(incoming: number[] | undefined, cells: Uint8Array, round: number, difficulty: Difficulty) {
  if (incoming && incoming.length > 0) return resolveWave(cells, incoming, Math.random);
  return rollWave(cells, round, difficulty, Math.random);
}

function savedCountdown(untilSpawn: number | undefined, round: number) {
  if (untilSpawn) return untilSpawn;
  const left = SPAWN_EVERY - (round % SPAWN_EVERY);
  return left === 0 ? SPAWN_EVERY : left;
}

function toState(
  save: Pick<SiegeSave, 'cells' | 'round' | 'score' | 'sweepArmed' | 'untilSpawn' | 'incoming'>,
  difficulty: Difficulty,
): SiegeState {
  const cells = Uint8Array.from(save.cells);
  return {
    cells,
    round: save.round,
    score: save.score,
    sweepArmed: save.sweepArmed,
    status: 'playing',
    untilSpawn: savedCountdown(save.untilSpawn, save.round),
    incoming: savedWave(save.incoming, cells, save.round, difficulty),
  };
}

function snapshot(state: SiegeState): SiegeCheckpoint {
  return {
    round: state.round,
    score: state.score,
    sweepArmed: state.sweepArmed,
    cells: Array.from(state.cells),
    untilSpawn: state.untilSpawn,
    incoming: state.incoming.slice(),
  };
}

function moveNote(gained: number, swept: boolean, captured: number, armed: boolean) {
  const name = PIECE_NAME[captured] ?? '';
  if (swept) {
    const base = gained > 0 ? `大杀四方，+${gained}` : '大杀四方';
    return armed ? `${base}。下一手还会大杀四方` : base;
  }
  if (gained > 0) {
    const text = name ? `吃掉${name}，+${gained}` : `吃子，+${gained}`;
    return armed ? `${text}。下一手会大杀四方` : text;
  }
  return armed ? '下一手会大杀四方' : '';
}

export function SiegeGame({ launch, hint, onHome, onFinish }: SiegeGameProps) {
  const { difficulty } = launch;
  const [state, setState] = useState<SiegeState>(() => toState(launch, launch.difficulty));
  const resumed = useRef(state);
  const [phase, setPhase] = useState<'player' | 'black'>(launch.awaitingBlack ? 'black' : 'player');
  const [undoUsed, setUndoUsed] = useState(launch.undoUsed);
  const [checkpoint, setCheckpoint] = useState<SiegeCheckpoint | null>(
    launch.awaitingBlack && !launch.guard ? null : launch.checkpoint,
  );
  const [guard, setGuard] = useState<SiegeCheckpoint | null>(launch.guard ?? (launch.awaitingBlack ? launch.checkpoint : null));
  const [note, setNote] = useState('');
  const [guardOpen, setGuardOpen] = useState(false);
  const [surrendered, setSurrendered] = useState(false);
  const [best, setBest] = useState(() => {
    const stored = loadSiegeBest();
    return launch.score > stored ? storeSiegeBest(launch.score) : stored;
  });

  const generation = useRef(0);
  const finished = useRef(false);
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  function settle(result: 'win' | 'lose', score: number) {
    if (finished.current) return;
    finished.current = true;
    setBest(storeSiegeBest(score));
    onFinishRef.current(result, difficulty);
  }

  function remember(score: number) {
    setBest((current) => (score > current ? storeSiegeBest(score) : current));
  }

  useEffect(() => {
    if (state.status !== 'playing') return;
    const save: SiegeSave = {
      mode: 'siege',
      difficulty,
      round: state.round,
      score: state.score,
      sweepArmed: state.sweepArmed,
      undoUsed,
      awaitingBlack: phase === 'black',
      cells: Array.from(state.cells),
      untilSpawn: state.untilSpawn,
      incoming: state.incoming.slice(),
      checkpoint,
      guard,
    };
    writeSave(save);
  }, [checkpoint, difficulty, guard, phase, state, undoUsed]);

  function protect(snap: SiegeCheckpoint) {
    setState(toState(snap, difficulty));
    setGuard(null);
    setPhase('player');
    setNote('車被黑方吃掉了，但在新手保护期内可以反悔。');
    setGuardOpen(true);
  }

  function finishBlack(after: SiegeState, snap: SiegeCheckpoint) {
    if (after.status === 'lose' && snap.round < GUARD_ROUNDS) {
      protect(snap);
      return;
    }
    setState(after);
    setGuard(null);
    setPhase('player');
    if (after.status === 'playing' && !undoUsed) setCheckpoint(snap);
    remember(after.score);
    if (after.status !== 'playing') settle(after.status, after.score);
  }

  useEffect(() => {
    if (!launch.awaitingBlack) return;
    const snap = launch.guard ?? launch.checkpoint;
    if (!snap) return;
    const gen = generation.current + 1;
    generation.current = gen;
    const timer = window.setTimeout(() => {
      if (generation.current !== gen || finished.current) return;
      const after = blackTurn(resumed.current, difficulty, Math.random);
      if (after.status === 'lose' && snap.round < GUARD_ROUNDS) {
        protect(snap);
        return;
      }
      setState(after);
      setGuard(null);
      setPhase('player');
      if (after.status === 'playing' && !launch.undoUsed) setCheckpoint(snap);
      setBest((current) => (after.score > current ? storeSiegeBest(after.score) : current));
      if (after.status !== 'playing') {
        finished.current = true;
        onFinishRef.current(after.status, difficulty);
      }
    }, 420);
    return () => window.clearTimeout(timer);
  }, [difficulty, launch]);

  const yourTurn = phase === 'player' && state.status === 'playing';
  const danger = yourTurn && rookInDanger(state.cells);
  const targets = yourTurn ? rookTargets(state.cells) : [];
  const boardEmpty = countBlack(state.cells) === 0;

  function onCell(index: number) {
    if (!yourTurn) return;
    const played = playRook(state, index);
    if (!played) return;
    const snap = snapshot(state);
    const gen = generation.current + 1;
    generation.current = gen;
    setGuard(snap);
    setState(played.state);
    setNote(moveNote(played.gained, played.swept, played.captured, played.state.sweepArmed));
    setPhase('black');
    window.setTimeout(() => {
      if (generation.current !== gen) return;
      finishBlack(blackTurn(played.state, difficulty, Math.random), snap);
    }, 420);
  }

  const undoTarget = phase === 'black' ? guard : checkpoint;

  function undo() {
    if (undoUsed || !undoTarget || state.status !== 'playing') return;
    generation.current += 1;
    setState(toState(undoTarget, difficulty));
    setGuard(null);
    setCheckpoint(null);
    setUndoUsed(true);
    setPhase('player');
    setNote('已退回这一步');
  }

  function surrender() {
    if (state.status !== 'playing') return;
    generation.current += 1;
    setSurrendered(true);
    setState((current) => ({ ...current, status: 'lose' }));
    settle('lose', state.score);
  }

  const text =
    state.status === 'win'
      ? `你坚持了 ${TARGET_ROUNDS} 回合，通关了`
      : state.status === 'lose'
        ? surrendered
          ? '你投降了，达达利亚赢了'
          : '车被吃掉了，达达利亚赢了'
        : phase === 'black'
          ? boardEmpty
            ? '场上没有黑棋，正在补子…'
            : '达达利亚正在走一枚棋…'
          : note
            ? note
            : danger
              ? '你的车正在被瞄准，躲开或吃掉它'
              : state.sweepArmed
                ? '下一手落子会大杀四方'
                : '点绿色交叉，移动红车';

  return (
    <>
      <header className="top">
        <div>
          <h1>孤「車」奋战</h1>
          <p>
            {LEVEL_LABEL[difficulty]} · {hint}
          </p>
          <p className="siege-stats">
            <span>
              当前回合 <strong>{state.round}</strong>
            </span>
            <span>
              当前分数 <strong>{state.score}</strong>
            </span>
            <span>
              历史最高 <strong>{best}</strong>
            </span>
            <span>
              距下次补子还有 <strong>{state.untilSpawn}</strong> 回合
            </span>
            {state.round < GUARD_ROUNDS && (
              <span>
                新手保护期还剩 <strong>{GUARD_ROUNDS - state.round}</strong> 回合，失败可免费退回
              </span>
            )}
          </p>
          <p className="siege-next">
            <span>下次补子</span>
            {state.incoming.map((rank, index) => (
              <span key={`${rank}-${index}`} className="siege-token">
                {PIECE_NAME[rank]}
              </span>
            ))}
          </p>
        </div>
        <button type="button" className="ghost" onClick={onHome}>
          返回
        </button>
      </header>

      <main className="stage">
        <section className={yourTurn || state.status === 'win' ? 'seat active' : 'seat'}>
          <Portrait who="human" />
          <h2>旅行者</h2>
          <p>
            <span className="chip red">红</span>
            红车 · 先手
          </p>
        </section>

        <SiegeBoard
          cells={state.cells}
          targets={targets}
          interactive={yourTurn}
          inDanger={danger}
          label={`孤车奋战棋盘，${text}`}
          onCell={onCell}
        />

        <section className={phase === 'black' || state.status === 'lose' ? 'seat active thinking' : 'seat'}>
          <Portrait who="ai" />
          <h2>达达利亚</h2>
          <p>
            <span className="chip black">黑</span>
            黑方 · 后手
          </p>
        </section>
      </main>

      <footer className="bar">
        <div>
          <p className={`status status-${state.status}`} aria-live="polite">
            {text}
          </p>
          <p className="rule-line">
            你只有一辆红车，每回合先走，上下左右任意格，不能跳子，能吃任何黑棋。黑方每回合只走一枚棋。每 {SPAWN_EVERY}{' '}
            回合补一次子，卒一次 3 枚，士及以上一次 1 到 3 枚，下一波会提前显示。场上没有黑棋时立刻补子，倒计时重新计算。新手保护期内车被吃掉会立刻退回上一步，不消耗悔棋，可以反复触发。吃掉「将」后，下一手落子会吃掉同一行和同一列的棋子。坚持{' '}
            {TARGET_ROUNDS} 回合即通关。
          </p>
        </div>
        <div className="actions">
          <button type="button" className="ghost" onClick={undo} disabled={undoUsed || !undoTarget || state.status !== 'playing'}>
            {undoUsed ? '悔棋已用' : '悔棋'}
          </button>
          <button type="button" className="ghost danger" onClick={surrender} disabled={state.status !== 'playing'}>
            投降
          </button>
        </div>
      </footer>
      {guardOpen && (
        <div className="veil" role="presentation">
          <div className="dialog draw-card" role="dialog" aria-modal="true" aria-labelledby="guard-title">
            <h2 id="guard-title">新手保护期</h2>
            <p>車被黑方吃掉了，但在新手保护期内可以反悔。</p>
            <button type="button" className="primary" onClick={() => setGuardOpen(false)}>
              知道了
            </button>
          </div>
        </div>
      )}
    </>
  );
}
