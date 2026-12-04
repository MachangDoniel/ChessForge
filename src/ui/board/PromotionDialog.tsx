import { useEffect } from 'react';
import type { Color, CompiledVariant } from '../../engine';
import { PieceIcon } from '../pieces/PieceSvg';

interface Props {
  cv: CompiledVariant;
  color: Color;
  codes: number[];
  /** Visual column (0 = left edge) of the promotion square. */
  column: number;
  /** Whether the promotion square is on the top edge (the list grows downward) or the bottom. */
  fromTop: boolean;
  files: number;
  onPick: (code: number) => void;
  onCancel: () => void;
}

/** Promotion picker anchored to the promotion square, offering exactly the variant's promotion pieces. */
export function PromotionDialog({ cv, color, codes, column, fromTop, files, onPick, onCancel }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      const n = Number(e.key);
      if (n >= 1 && n <= codes.length) onPick(codes[n - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [codes, onPick, onCancel]);

  return (
    <div className="promo-scrim" onPointerDown={(e) => { e.stopPropagation(); onCancel(); }}>
      <div
        className={`promo-list ${fromTop ? 'top' : 'bottom'}`}
        style={{ left: `${(column * 100) / files}%`, width: `${100 / files}%` }}
        role="dialog"
        aria-label="Choose promotion piece"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {codes.filter((code) => cv.pieces[code]).map((code, i) => {
          const def = cv.pieces[code].def;
          return (
            <button key={code} className="promo-choice" onClick={() => onPick(code)} title={`${def.name} (${i + 1})`} aria-label={`Promote to ${def.name}`}>
              <PieceIcon def={def} color={color} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
