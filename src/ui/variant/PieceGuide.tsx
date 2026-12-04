import { useState } from 'react';
import type { BoardGeometry, CompiledVariant, PieceDefinition } from '../../engine';
import { useSettings } from '../../state/settings';
import { Modal } from '../common/Modal';
import { PieceSvg } from '../pieces/PieceSvg';
import { MovementDiagram } from './MovementDiagram';

/** Legend for MovementDiagram: which marks are slides and which are jumps. */
export function MoveLegend({ piece }: { piece: PieceDefinition }) {
  const kinds = new Set(piece.movement.map((c) => c.kind));
  if (piece.traits.pawn) return <p className="legend-note">Pawns move straight ahead and capture diagonally.</p>;
  return (
    <div className="vi-legend">
      {kinds.has('slide') && <span><i className="mini-mark part-a" /> Slides: as far as the path is clear</span>}
      {kinds.has('leap') && <span><i className={`mini-mark ${kinds.has('slide') ? 'part-b' : 'part-a'}`} /> Jumps: can leap over pieces</span>}
    </div>
  );
}

/** Every piece in the game, with how it moves. Tap a row to see its moves on a mini board. */
export function PieceGuide({ cv }: { cv: CompiledVariant }) {
  const theme = useSettings((s) => s.boardTheme);
  const [open, setOpen] = useState<string | null>(cv.def.featuredPiece ?? null);
  const pieces = cv.pieces.slice(1).map((p) => p.def);
  return (
    <div className="piece-guide">
      <p className="muted small">Right-click (or long-press) any piece on the board to see how it moves.</p>
      {pieces.map((p) => (
        <div key={p.id} className={`pg-row${open === p.id ? ' open' : ''}`}>
          <button className="pg-head" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
            <PieceSvg pieceId={p.id} color={0} className="pg-icon" />
            <span className="pg-text">
              <b>{p.name}{p.id === cv.def.featuredPiece && <span className="pg-new">New</span>}</b>
              <small>{p.description}</small>
            </span>
            <span className="pg-value">{p.value ? Math.round(p.value / 100) : '∞'}</span>
          </button>
          {open === p.id && (
            <div className="pg-body">
              <MovementDiagram piece={p} geometry={cv.def.geometry} theme={theme} />
              <MoveLegend piece={p} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function PieceInfoModal({ piece, geometry, onClose }: { piece: PieceDefinition | null; geometry: BoardGeometry; onClose: () => void }) {
  const theme = useSettings((s) => s.boardTheme);
  if (!piece) return null;
  return (
    <Modal open onClose={onClose} title={piece.name} className="piece-info">
      <div className="pi-head">
        <PieceSvg pieceId={piece.id} color={0} className="pi-icon" />
        <p>{piece.description}</p>
      </div>
      <MovementDiagram piece={piece} geometry={geometry} theme={theme} />
      <MoveLegend piece={piece} />
      <p className="muted small">Worth about {piece.value ? Math.round(piece.value / 100) : '∞'} points.</p>
    </Modal>
  );
}
