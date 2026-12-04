import { useEffect, useRef } from 'react';
import type { MoveRecord } from '../../engine';
import { Icon } from '../icons';

interface Props {
  history: readonly MoveRecord[];
  reviewPly: number | null;
  onSelect: (ply: number | null) => void;
  compact?: boolean;
}

/** SAN move list in pairs; clicking a move reviews that position. */
export function MoveList({ history, reviewPly, onSelect, compact }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const live = history.length;
  const current = reviewPly ?? live;

  useEffect(() => {
    const el = listRef.current?.querySelector('.mv.current');
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current, live]);

  const rows = [];
  for (let i = 0; i < history.length; i += 2) {
    const cell = (ply: number) => {
      const r = history[ply];
      if (!r) return <span className="mv empty" />;
      return (
        <button className={`mv ${current === ply + 1 ? 'current' : ''} ${r.captured ? 'capture' : ''} ${r.check ? 'check' : ''}`} onClick={() => onSelect(ply + 1 === live ? null : ply + 1)}>
          {r.san}
        </button>
      );
    };
    rows.push(
      <div className="mv-row" key={i}>
        <span className="mv-num">{i / 2 + 1}.</span>
        {cell(i)}
        {cell(i + 1)}
      </div>,
    );
  }

  return (
    <div className={`move-list ${compact ? 'compact' : ''}`}>
      <div className="mv-scroll" ref={listRef}>
        {rows.length ? rows : <div className="mv-empty">Make the first move!</div>}
      </div>
      <div className="mv-nav">
        <button className="icon-btn ghost" onClick={() => onSelect(0)} disabled={current === 0} aria-label="First move"><Icon name="first" /></button>
        <button className="icon-btn ghost" onClick={() => onSelect(current - 1)} disabled={current === 0} aria-label="Previous move"><Icon name="prev" /></button>
        <button className="icon-btn ghost" onClick={() => onSelect(current + 1 >= live ? null : current + 1)} disabled={reviewPly === null} aria-label="Next move"><Icon name="next" /></button>
        <button className="icon-btn ghost" onClick={() => onSelect(null)} disabled={reviewPly === null} aria-label="Back to live position"><Icon name="last" /></button>
      </div>
    </div>
  );
}
