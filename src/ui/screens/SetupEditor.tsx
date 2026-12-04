import { useMemo, useState } from 'react';
import { PIECES, STANDARD_GEOMETRY, STANDARD_RULES, type PieceDefinition, type VariantDefinition } from '../../engine';
import { newId, useCustom } from '../../state/custom';
import { useSettings } from '../../state/settings';
import { useUi } from '../../state/ui';
import { getVariant } from '../../variants';
import { buildPiece } from '../../variants/custom';
import { Icon } from '../icons';
import { PieceIcon } from '../pieces/PieceSvg';

/** A placed piece: piece id and colour (0 = white, 1 = black). */
type Cell = { id: string; color: 0 | 1 } | null;

const BUILT_IN = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn', 'amazon', 'archbishop', 'chancellor'];
const CLASSIC_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

/** Board cells (index = rank * 8 + file, rank 0 = White's back rank) from a FEN placement. */
function cellsFromFen(placement: string, byLetter: Map<string, string>): Cell[] {
  const cells: Cell[] = new Array(64).fill(null);
  placement.split('/').forEach((row, i) => {
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) file += Number(ch);
      else {
        const id = byLetter.get(ch.toUpperCase());
        if (id) cells[(7 - i) * 8 + file] = { id, color: ch === ch.toUpperCase() ? 0 : 1 };
        file++;
      }
    }
  });
  return cells;
}

function fenFromCells(cells: Cell[], letterOf: (id: string) => string): string {
  const rows: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const c = cells[rank * 8 + file];
      if (!c) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      const l = letterOf(c.id);
      row += c.color === 0 ? l : l.toLowerCase();
    }
    rows.push(row + (empty ? empty : ''));
  }
  return rows.join('/');
}

export function SetupEditor() {
  const editing = useUi((s) => s.editing);
  const { go, openSetup } = useUi();
  const { pieces: mySpecs, saveVariant } = useCustom();
  const theme = useSettings((s) => s.boardTheme);
  const existing = editing ? getVariant(editing) : null;

  // Every piece you can place: built-ins, your own pieces, and pieces carried by the game being edited.
  const palette = useMemo(() => {
    const map = new Map<string, PieceDefinition>();
    for (const id of BUILT_IN) map.set(id, PIECES[id]);
    for (const p of existing?.customPieces ?? []) map.set(p.id, p);
    for (const spec of mySpecs) {
      try { map.set(spec.id, buildPiece(spec)); } catch { /* skip */ }
    }
    return map;
  }, [mySpecs, existing]);
  const byLetter = useMemo(() => new Map([...palette.values()].map((p) => [p.letter, p.id])), [palette]);

  const [name, setName] = useState(existing?.name ?? 'My game');
  const [cells, setCells] = useState<Cell[]>(() => cellsFromFen((existing?.startFen ?? CLASSIC_FEN).split(' ')[0], byLetter));
  const [brush, setBrush] = useState<{ id: string; color: 0 | 1 } | 'erase'>({ id: mySpecs[0]?.id ?? 'queen', color: 0 });
  const [castling, setCastling] = useState(existing ? existing.rules.castling !== null : true);
  const [enPassant, setEnPassant] = useState(existing ? existing.rules.enPassant : true);
  const [promotion, setPromotion] = useState<string[] | null>(existing ? [...existing.promotion] : null);
  const [error, setError] = useState<string | null>(null);

  const onBoard = [...new Set(cells.filter(Boolean).map((c) => c!.id))];
  const promotable = [...new Set([...onBoard, ...(promotion ?? [])])].filter((id) => {
    const t = palette.get(id)?.traits;
    return t && !t.royal && !t.pawn;
  });
  const promo = promotion ?? promotable;

  const paint = (sq: number) => {
    setError(null);
    setCells((cs) => {
      const next = [...cs];
      next[sq] = brush === 'erase' || (cs[sq]?.id === brush.id && cs[sq]?.color === brush.color) ? null : { ...brush };
      return next;
    });
  };

  const mirror = () =>
    setCells((cs) => cs.map((c, sq) => {
      const rank = Math.floor(sq / 8);
      if (rank >= 4) {
        const src = cs[(7 - rank) * 8 + (sq % 8)];
        return src ? { id: src.id, color: 1 } : null;
      }
      return c && c.color === 0 ? c : null;
    }));

  const build = (): VariantDefinition => {
    const roster = [...new Set(['king', ...onBoard, ...promo])];
    const letterOf = (id: string) => palette.get(id)!.letter;
    const at = (file: number, rank: number) => cells[rank * 8 + file];
    const rights = castling
      ? [['K', 7, 0, 0], ['Q', 0, 0, 0], ['k', 7, 7, 1], ['q', 0, 7, 1]]
          .filter(([, f, r, color]) => at(4, r as number)?.id === 'king' && at(4, r as number)?.color === color && at(f as number, r as number)?.id === 'rook' && at(f as number, r as number)?.color === color)
          .map(([l]) => l).join('')
      : '';
    const customPieces = roster.map((id) => palette.get(id)!).filter((p) => p.id.startsWith('cp-'));
    return {
      id: existing?.id ?? newId('custom'),
      name: name.trim() || 'My game',
      tagline: customPieces.length ? `With ${customPieces.map((p) => p.name).join(', ')}.` : 'A custom setup.',
      geometry: STANDARD_GEOMETRY,
      pieces: roster,
      startFen: `${fenFromCells(cells, letterOf)} w ${rights || '-'} - 0 1`,
      promotion: promo.filter((id) => roster.includes(id)),
      rules: { ...STANDARD_RULES, castling: castling ? STANDARD_RULES.castling : null, enPassant },
      instructions: [],
      featuredPiece: customPieces[0]?.id,
      difficulty: 'Wild',
      customPieces,
    };
  };

  const save = (andPlay: boolean) => {
    try {
      const def = saveVariant(build());
      go('create');
      if (andPlay) {
        go('home');
        openSetup(def.id);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="setup-editor">
      <section className="se-board-col">
        <div className={`se-board board theme-${theme}`} role="grid" aria-label="Starting position editor">
          {Array.from({ length: 64 }, (_, i) => {
            const rank = 7 - Math.floor(i / 8);
            const file = i % 8;
            const sq = rank * 8 + file;
            const c = cells[sq];
            return (
              <button key={sq} className={`se-sq ${(file + rank) % 2 === 1 ? 'light' : 'dark'}`} onClick={() => paint(sq)} aria-label={`${'abcdefgh'[file]}${rank + 1}${c ? ` ${c.color ? 'black' : 'white'} ${palette.get(c.id)?.name}` : ''}`}>
                {c && palette.get(c.id) && <PieceIcon def={palette.get(c.id)!} color={c.color} />}
              </button>
            );
          })}
        </div>
        <div className="se-tools">
          <button className="btn" onClick={() => setCells(cellsFromFen(CLASSIC_FEN, byLetter))}>Classic setup</button>
          <button className="btn" onClick={mirror}>Copy White to Black</button>
          <button className="btn" onClick={() => setCells(new Array(64).fill(null))}>Clear</button>
        </div>
      </section>

      <aside className="se-panel">
        <header className="panel-head">
          <button className="icon-btn ghost" onClick={() => go('create')} aria-label="Back"><Icon name="back" /></button>
          <h1>{existing ? 'Edit game' : 'New game setup'}</h1>
        </header>
        <label className="field">
          <span>Name</span>
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="field">
          <span>Place pieces: pick one, then tap squares</span>
          {[0, 1].map((color) => (
            <div key={color} className="palette">
              {[...palette.values()].map((p) => (
                <button key={p.id} className={`pal${brush !== 'erase' && brush.id === p.id && brush.color === color ? ' active' : ''}`} onClick={() => setBrush({ id: p.id, color: color as 0 | 1 })} title={`${color ? 'Black' : 'White'} ${p.name}`}>
                  <PieceIcon def={p} color={color as 0 | 1} />
                </button>
              ))}
            </div>
          ))}
          <button className={`btn${brush === 'erase' ? ' primary' : ''}`} onClick={() => setBrush('erase')}>Eraser</button>
        </div>

        <div className="field">
          <span>Pawns can promote to</span>
          <div className="chip-row">
            {promotable.map((id) => (
              <label key={id} className={`chip check${promo.includes(id) ? ' active' : ''}`}>
                <input type="checkbox" checked={promo.includes(id)} onChange={() => setPromotion(promo.includes(id) ? promo.filter((x) => x !== id) : [...promo, id])} />
                {palette.get(id)?.name}
              </label>
            ))}
            {promotable.length === 0 && <small className="muted">Place some pieces first.</small>}
          </div>
        </div>

        <div className="field">
          <span>Rules</span>
          <label className="check-row"><input type="checkbox" checked={castling} onChange={(e) => setCastling(e.target.checked)} /> Castling (king on e1/e8, rooks in the corners)</label>
          <label className="check-row"><input type="checkbox" checked={enPassant} onChange={(e) => setEnPassant(e.target.checked)} /> En passant</label>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="editor-actions">
          <button className="btn" onClick={() => save(false)}>Save</button>
          <button className="btn primary" onClick={() => save(true)}>Save and play</button>
        </div>
      </aside>
    </div>
  );
}
