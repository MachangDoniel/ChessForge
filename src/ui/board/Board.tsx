import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { fileOf, isPromotion, moveExtra, rankOf, squareName, squareOf, type Color, type CompiledVariant, type Move } from '../../engine';
import { play as playSound } from '../../audio/sounds';
import type { AnimationHint } from '../../state/session';
import { PieceIcon } from '../pieces/PieceSvg';
import { PromotionDialog } from './PromotionDialog';

export interface BoardProps {
  cv: CompiledVariant;
  board: Int8Array;
  orientation: Color;
  seq: number;
  animate: readonly AnimationHint[];
  lastMove: AnimationHint | null;
  checkSquare: number | null;
  /** Colour whose pieces the user may pick up; null = board is read-only. */
  movableColor: Color | null;
  getTargets: (from: number) => Map<number, Move[]>;
  onMove: (from: number, to: number, promotionCode: number) => void;
  showLegalMoves: boolean;
  showCoordinates: boolean;
  animationMs: number;
  theme: string;
  /** Called when the user interacts with a read-only board (e.g. to exit review mode). */
  onReadOnlyInteract?: () => void;
  /** Right-click (or long-press on touch) on a piece: show how it moves. */
  onPieceInfo?: (pieceId: string) => void;
  /** Suggested move to outline (admin move hints). */
  hint?: AnimationHint | null;
}

interface Layout {
  board: Int8Array;
  ids: number[];
  nextId: number;
  exiting: { id: number; piece: number; sq: number }[];
}

function initialLayout(board: Int8Array): Layout {
  let nextId = 1;
  const ids = Array.from(board, (p) => (p ? nextId++ : 0));
  return { board, ids, nextId, exiting: [] };
}

/** Carries piece identities across board changes so that moved pieces animate instead of re-mounting. */
function nextLayout(prev: Layout, board: Int8Array, hints: readonly AnimationHint[]): Layout {
  const ids = new Array<number>(board.length).fill(0);
  const used = new Set<number>();
  let nextId = prev.nextId;
  for (const h of hints) {
    const id = prev.ids[h.from];
    if (id && board[h.to] !== 0 && !used.has(id)) {
      ids[h.to] = id;
      used.add(id);
    }
  }
  for (let sq = 0; sq < board.length; sq++) {
    if (board[sq] === 0 || ids[sq]) continue;
    const id = prev.ids[sq];
    if (id && prev.board[sq] === board[sq] && !used.has(id)) {
      ids[sq] = id;
      used.add(id);
    } else {
      ids[sq] = nextId++;
    }
  }
  const exiting: Layout['exiting'] = [];
  if (hints.length) {
    for (let sq = 0; sq < prev.board.length; sq++) {
      const id = prev.ids[sq];
      if (id && !used.has(id)) exiting.push({ id, piece: prev.board[sq], sq });
    }
  }
  return { board, ids, nextId, exiting };
}

const colorOf = (p: number): Color => (p > 0 ? 0 : 1);

export function Board(props: BoardProps) {
  const { cv, board, orientation, movableColor, getTargets, onMove, animationMs } = props;
  const g = cv.geometry;
  const rootRef = useRef<HTMLDivElement>(null);
  const pieceEls = useRef(new Map<number, HTMLDivElement>());

  const [layout, setLayout] = useState(() => initialLayout(board));
  if (layout.board !== board) setLayout(nextLayout(layout, board, props.animate));

  const [selected, setSelected] = useState<number | null>(null);
  const [targets, setTargets] = useState<Map<number, Move[]>>(new Map());
  const [hoverSq, setHoverSq] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<{ from: number; to: number; codes: number[] } | null>(null);
  const [focusSq, setFocusSq] = useState<number | null>(null);
  const [shakeSq, setShakeSq] = useState<number | null>(null);
  const drag = useRef<{ pointerId: number; from: number; startX: number; startY: number; dragging: boolean; deselectOnUp: boolean; pieceId: number } | null>(null);

  // Clear exiting (captured) pieces once their fade-out has finished.
  useEffect(() => {
    if (!layout.exiting.length) return;
    const t = setTimeout(() => setLayout((l) => (l.exiting.length ? { ...l, exiting: [] } : l)), animationMs + 260);
    return () => clearTimeout(t);
  }, [layout.exiting, animationMs]);

  // Any external board change invalidates the current selection.
  useEffect(() => {
    setSelected(null);
    setTargets(new Map());
    setPromotion(null);
  }, [props.seq, movableColor]);

  // ---------------------------------------------------------------- geometry helpers

  const toXY = useCallback(
    (sq: number) => {
      const f = fileOf(g, sq);
      const r = rankOf(g, sq);
      return orientation === 0 ? { x: f, y: g.ranks - 1 - r } : { x: g.files - 1 - f, y: r };
    },
    [g, orientation],
  );

  const transformFor = (sq: number) => {
    const { x, y } = toXY(sq);
    return `translate(${x * 100}%, ${y * 100}%)`;
  };

  const squareAtPoint = (clientX: number, clientY: number): number | null => {
    const rect = rootRef.current!.getBoundingClientRect();
    const x = Math.floor(((clientX - rect.left) / rect.width) * g.files);
    const y = Math.floor(((clientY - rect.top) / rect.height) * g.ranks);
    if (x < 0 || y < 0 || x >= g.files || y >= g.ranks) return null;
    return orientation === 0 ? squareOf(g, x, g.ranks - 1 - y) : squareOf(g, g.files - 1 - x, y);
  };

  // ---------------------------------------------------------------- selection & moving

  const select = (sq: number | null) => {
    setSelected(sq);
    setTargets(sq === null ? new Map() : getTargets(sq));
    if (sq !== null) playSound('select');
  };

  const isMovable = (sq: number) => movableColor !== null && board[sq] !== 0 && colorOf(board[sq]) === movableColor;

  const commit = (from: number, to: number, moves: Move[]) => {
    // Only a genuine promotion (several FLAG_PROMO moves) needs the picker.
    const promos = moves.filter(isPromotion);
    if (promos.length > 1) {
      setPromotion({ from, to, codes: promos.map(moveExtra) });
      return;
    }
    select(null);
    onMove(from, to, promos.length === 1 ? moveExtra(promos[0]) : 0);
  };

  const rejectAt = (sq: number) => {
    setShakeSq(sq);
    setTimeout(() => setShakeSq(null), 350);
  };

  const handlePress = (sq: number): 'drag' | 'none' => {
    if (movableColor === null) {
      props.onReadOnlyInteract?.();
      return 'none';
    }
    if (selected !== null && targets.has(sq)) {
      commit(selected, sq, targets.get(sq)!);
      return 'none';
    }
    if (isMovable(sq)) {
      if (selected !== sq) select(sq);
      return 'drag';
    }
    if (selected !== null && board[sq] === 0) rejectAt(sq);
    select(null);
    return 'none';
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || promotion) return;
    const sq = squareAtPoint(e.clientX, e.clientY);
    if (sq === null) return;
    setFocusSq(null);
    const wasSelected = selected === sq;
    if (handlePress(sq) === 'drag') {
      rootRef.current!.setPointerCapture(e.pointerId);
      drag.current = {
        pointerId: e.pointerId, from: sq, startX: e.clientX, startY: e.clientY,
        dragging: false, deselectOnUp: wasSelected, pieceId: layout.ids[sq],
      };
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.dragging && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 5) return;
    const el = pieceEls.current.get(d.pieceId);
    if (!el) return;
    if (!d.dragging) {
      d.dragging = true;
      el.classList.add('dragging');
    }
    const rect = rootRef.current!.getBoundingClientRect();
    const size = rect.width / g.files;
    el.style.transition = 'none';
    el.style.transform = `translate(${e.clientX - rect.left - size / 2}px, ${e.clientY - rect.top - size / 2}px) scale(1.12)`;
    const over = squareAtPoint(e.clientX, e.clientY);
    setHoverSq((h) => (h === over ? h : over));
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setHoverSq(null);
    const el = pieceEls.current.get(d.pieceId);
    if (!d.dragging) {
      if (d.deselectOnUp) select(null);
      return;
    }
    const to = cancelled ? null : squareAtPoint(e.clientX, e.clientY);
    const moves = to !== null ? getTargets(d.from).get(to) : undefined;
    if (el) {
      el.classList.remove('dragging');
      el.style.transition = '';
      el.style.transform = transformFor(to !== null && moves ? to : d.from);
    }
    if (to !== null && moves) commit(d.from, to, moves);
    else if (to !== null && to !== d.from) {
      playSound('illegal');
      rejectAt(to);
    }
  };

  // ---------------------------------------------------------------- keyboard

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cur = focusSq ?? selected ?? (orientation === 0 ? squareOf(g, 4, 1) : squareOf(g, 4, g.ranks - 2));
    const { x, y } = toXY(cur);
    const delta: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (delta[e.key]) {
      e.preventDefault();
      const nx = Math.min(g.files - 1, Math.max(0, x + delta[e.key][0]));
      const ny = Math.min(g.ranks - 1, Math.max(0, y + delta[e.key][1]));
      setFocusSq(orientation === 0 ? squareOf(g, nx, g.ranks - 1 - ny) : squareOf(g, g.files - 1 - nx, ny));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handlePress(cur);
    } else if (e.key === 'Escape') {
      select(null);
    }
  };

  // ---------------------------------------------------------------- render

  const style = { '--anim-ms': `${animationMs}ms` } as CSSProperties;
  const highlight = (sq: number, cls: string, key?: string) => (
    <div key={key ?? `${cls}-${sq}`} className={`hl ${cls}`} style={{ transform: transformFor(sq) }} />
  );

  const squares = [];
  for (let y = 0; y < g.ranks; y++) {
    for (let x = 0; x < g.files; x++) {
      const light = (x + y) % 2 === 0;
      squares.push(<div key={`${x}-${y}`} className={`sq ${light ? 'light' : 'dark'}`} />);
    }
  }

  const coords = [];
  if (props.showCoordinates) {
    for (let i = 0; i < g.files; i++) {
      const file = orientation === 0 ? i : g.files - 1 - i;
      coords.push(
        <span key={`f${i}`} className={`coord file ${(i + g.ranks - 1) % 2 === 0 ? 'on-light' : 'on-dark'}`} style={{ left: `${(i + 1) * (100 / g.files)}%` }}>
          {String.fromCharCode(97 + file)}
        </span>,
      );
    }
    for (let i = 0; i < g.ranks; i++) {
      const rank = orientation === 0 ? g.ranks - i : i + 1;
      coords.push(
        <span key={`r${i}`} className={`coord rank ${i % 2 === 0 ? 'on-light' : 'on-dark'}`} style={{ top: `${i * (100 / g.ranks)}%` }}>
          {rank}
        </span>,
      );
    }
  }

  const label = (sq: number) => {
    const p = board[sq];
    const name = squareName(g, sq);
    if (!p) return name;
    return `${name} ${p > 0 ? 'white' : 'black'} ${cv.pieces[Math.abs(p)].def.name}`;
  };

  return (
    <div
      ref={rootRef}
      className={`board theme-${props.theme}${movableColor === null ? ' readonly' : ''}`}
      style={{ ...style, aspectRatio: `${g.files} / ${g.ranks}` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e, false)}
      onPointerCancel={(e) => endDrag(e, true)}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => {
        e.preventDefault();
        const sq = squareAtPoint(e.clientX, e.clientY);
        if (sq !== null && board[sq] !== 0) props.onPieceInfo?.(cv.pieces[Math.abs(board[sq])].def.id);
      }}
      tabIndex={0}
      role="application"
      aria-label={`Chess board. ${focusSq !== null ? label(focusSq) : 'Use arrow keys and Enter to move pieces.'}`}
    >
      <div className="squares" style={{ gridTemplateColumns: `repeat(${g.files}, 1fr)` }}>{squares}</div>
      <div className="layer" style={{ '--files': g.files, '--ranks': g.ranks } as CSSProperties}>
        {props.lastMove && highlight(props.lastMove.from, 'last', 'last-from')}
        {props.lastMove && highlight(props.lastMove.to, 'last', 'last-to')}
        {props.hint && highlight(props.hint.from, 'hint', 'hint-from')}
        {props.hint && highlight(props.hint.to, 'hint hint-to', 'hint-to')}
        {selected !== null && highlight(selected, 'selected')}
        {props.checkSquare !== null && props.checkSquare >= 0 && highlight(props.checkSquare, 'check', `check-${props.seq}`)}
        {hoverSq !== null && targets.has(hoverSq) && highlight(hoverSq, 'hover')}
        {shakeSq !== null && highlight(shakeSq, 'reject')}
        {focusSq !== null && highlight(focusSq, 'focus')}
        {props.showLegalMoves &&
          [...targets.keys()].map((sq) => highlight(sq, board[sq] !== 0 || targets.get(sq)!.some((m) => (m >>> 21) & 2) ? 'capture-ring' : 'dot'))}

        {layout.exiting.map((p) => (
          <div key={`x${p.id}`} className="piece exiting" style={{ transform: transformFor(p.sq) }}>
            <PieceIcon def={cv.pieces[Math.abs(p.piece)].def} color={colorOf(p.piece)} />
          </div>
        ))}
        {layout.ids.map((id, sq) => {
          if (!id) return null;
          const p = layout.board[sq];
          if (!p) return null;
          return (
            <div
              key={id}
              ref={(el) => {
                if (el) pieceEls.current.set(id, el);
                else pieceEls.current.delete(id);
              }}
              className={`piece${sq === selected ? ' lifted' : ''}${movableColor !== null && colorOf(p) === movableColor ? ' movable' : ''}`}
              style={{ transform: transformFor(sq) }}
            >
              <PieceIcon def={cv.pieces[Math.abs(p)].def} color={colorOf(p)} />
            </div>
          );
        })}
      </div>
      <div className="coords">{coords}</div>
      {promotion && (
        <PromotionDialog
          cv={cv}
          color={colorOf(board[promotion.from])}
          codes={promotion.codes}
          column={toXY(promotion.to).x}
          fromTop={toXY(promotion.to).y === 0}
          files={g.files}
          onPick={(code) => {
            const { from, to } = promotion;
            setPromotion(null);
            select(null);
            onMove(from, to, code);
          }}
          onCancel={() => setPromotion(null)}
        />
      )}
    </div>
  );
}
