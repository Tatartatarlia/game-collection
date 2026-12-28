import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { renderSiege, siegeCellAt } from '../render/siegeArt.ts';

type SiegeBoardProps = {
  cells: Uint8Array;
  targets: readonly number[];
  interactive: boolean;
  inDanger: boolean;
  label: string;
  onCell: (index: number) => void;
};

export function SiegeBoard({ cells, targets, interactive, inDanger, label, onCell }: SiegeBoardProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef<number | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width < 8 || size.height < 8) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pixelsW = Math.round(size.width * dpr);
    const pixelsH = Math.round(size.height * dpr);
    if (canvas.width !== pixelsW || canvas.height !== pixelsH) {
      canvas.width = pixelsW;
      canvas.height = pixelsH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderSiege(ctx, size.width, size.height, cells, interactive ? targets : [], interactive ? hoverRef.current : null, inDanger);
  }, [cells, inDanger, interactive, size.height, size.width, targets]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => {
      const width = Math.floor(wrap.clientWidth);
      const height = Math.floor(wrap.clientHeight);
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    paint();
  }, [paint]);

  useEffect(() => {
    if (!interactive) hoverRef.current = null;
    paint();
  }, [interactive, paint]);

  function cellFromEvent(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas || size.width < 8) return null;
    const rect = canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * size.width;
    const py = ((event.clientY - rect.top) / rect.height) * size.height;
    return siegeCellAt(px, py, size.width, size.height);
  }

  return (
    <div className="board-wrap siege" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className={interactive ? 'board interactive' : 'board'}
        role="application"
        aria-label={label}
        onPointerMove={(event) => {
          if (!interactive) return;
          const cell = cellFromEvent(event);
          if (hoverRef.current === cell) return;
          hoverRef.current = cell;
          paint();
        }}
        onPointerLeave={() => {
          hoverRef.current = null;
          paint();
        }}
        onPointerDown={(event) => {
          if (!interactive || event.button !== 0) return;
          const cell = cellFromEvent(event);
          if (cell === null) return;
          onCell(cell);
        }}
      />
    </div>
  );
}
