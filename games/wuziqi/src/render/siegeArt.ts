import { COLS, PIECE_NAME, ROWS, at, isBlack, rankOf, xy } from '../game/siege/rules.ts';

export type SiegeMetrics = {
  left: number;
  top: number;
  cell: number;
};

export function siegeMetrics(width: number, height: number): SiegeMetrics {
  const pad = Math.min(width, height) * 0.045;
  const cell = Math.min((width - pad * 2) / COLS, (height - pad * 2) / ROWS);
  return {
    left: (width - cell * COLS) / 2,
    top: (height - cell * ROWS) / 2,
    cell,
  };
}

export function siegeCellAt(px: number, py: number, width: number, height: number) {
  const metrics = siegeMetrics(width, height);
  const x = Math.floor((px - metrics.left) / metrics.cell);
  const y = Math.floor((py - metrics.top) / metrics.cell);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return at(x, y);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function plus(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x - size, y);
  ctx.lineTo(x + size, y);
  ctx.moveTo(x, y - size);
  ctx.lineTo(x, y + size);
  ctx.stroke();
}

function brackets(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const arm = size * 0.22;
  const inset = size * 0.08;
  ctx.beginPath();
  ctx.moveTo(x + inset, y + inset + arm);
  ctx.lineTo(x + inset, y + inset);
  ctx.lineTo(x + inset + arm, y + inset);
  ctx.moveTo(x + size - inset - arm, y + inset);
  ctx.lineTo(x + size - inset, y + inset);
  ctx.lineTo(x + size - inset, y + inset + arm);
  ctx.moveTo(x + inset, y + size - inset - arm);
  ctx.lineTo(x + inset, y + size - inset);
  ctx.lineTo(x + inset + arm, y + size - inset);
  ctx.moveTo(x + size - inset - arm, y + size - inset);
  ctx.lineTo(x + size - inset, y + size - inset);
  ctx.lineTo(x + size - inset, y + size - inset - arm);
  ctx.stroke();
}

export function renderSiege(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cells: Uint8Array,
  targets: readonly number[],
  hover: number | null,
  inDanger: boolean,
) {
  const metrics = siegeMetrics(width, height);
  const boardW = metrics.cell * COLS;
  const boardH = metrics.cell * ROWS;
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#8d5b34';
  roundRect(ctx, metrics.left - 12, metrics.top - 12, boardW + 24, boardH + 24, 18);
  ctx.fill();
  ctx.strokeStyle = '#e6c48a';
  ctx.lineWidth = 3;
  roundRect(ctx, metrics.left - 6, metrics.top - 6, boardW + 12, boardH + 12, 14);
  ctx.stroke();

  ctx.fillStyle = '#f4e6cb';
  roundRect(ctx, metrics.left, metrics.top, boardW, boardH, 6);
  ctx.fill();

  const targetSet = new Set(targets);
  ctx.strokeStyle = 'rgba(122, 78, 40, 0.35)';
  ctx.lineWidth = 1;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const index = at(x, y);
      const px = metrics.left + x * metrics.cell;
      const py = metrics.top + y * metrics.cell;
      if (hover === index && targetSet.has(index)) {
        ctx.fillStyle = 'rgba(226, 168, 72, 0.28)';
        ctx.fillRect(px + 1, py + 1, metrics.cell - 2, metrics.cell - 2);
      }
      ctx.strokeStyle = 'rgba(122, 78, 40, 0.35)';
      ctx.strokeRect(px, py, metrics.cell, metrics.cell);
    }
  }

  ctx.strokeStyle = '#3f9a45';
  ctx.lineWidth = Math.max(2, metrics.cell * 0.045);
  ctx.lineCap = 'round';
  for (const index of targets) {
    if ((cells[index] ?? 0) !== 0) continue;
    const { x, y } = xy(index);
    plus(
      ctx,
      metrics.left + (x + 0.5) * metrics.cell,
      metrics.top + (y + 0.5) * metrics.cell,
      metrics.cell * 0.16,
    );
  }

  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i] ?? 0;
    if (cell === 0) continue;
    const { x, y } = xy(i);
    const px = metrics.left + x * metrics.cell;
    const py = metrics.top + y * metrics.cell;
    const cx = px + metrics.cell / 2;
    const cy = py + metrics.cell / 2;
    const radius = metrics.cell * 0.34;
    const red = !isBlack(cell);
    const fill = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.4, radius * 0.15, cx, cy, radius);
    fill.addColorStop(0, '#fff8ee');
    fill.addColorStop(1, red ? '#f0c98a' : '#e7c48a');
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, metrics.cell * 0.035);
    ctx.strokeStyle = red ? '#a33b2c' : '#5c4632';
    ctx.stroke();
    if (targetSet.has(i)) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius + metrics.cell * 0.06, 0, Math.PI * 2);
      ctx.strokeStyle = '#3f9a45';
      ctx.lineWidth = Math.max(2, metrics.cell * 0.04);
      ctx.stroke();
    }
    ctx.fillStyle = red ? '#c4382a' : '#241c16';
    ctx.font = `700 ${metrics.cell * 0.42}px "KaiTi", "STKaiti", "Songti SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(PIECE_NAME[rankOf(cell)] ?? '', cx, cy + radius * 0.06);
    if (red) {
      ctx.strokeStyle = inDanger ? '#d4533a' : '#e2a24a';
      ctx.lineWidth = Math.max(2, metrics.cell * 0.04);
      brackets(ctx, px, py, metrics.cell);
    }
  }
}
