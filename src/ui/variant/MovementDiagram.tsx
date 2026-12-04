import { fileOf, previewMovement, rankOf, squareOf, type BoardGeometry, type PieceDefinition } from '../../engine';
import { PieceSvg } from '../pieces/PieceSvg';

const PART_CLASS = ['part-a', 'part-b', 'part-c'];

/** Static mini board showing where a piece can go, generated from its movement definition. */
export function MovementDiagram({ piece, geometry, theme }: { piece: PieceDefinition; geometry: BoardGeometry; theme: string }) {
  const g = geometry;
  const origin = squareOf(g, 3, 3);
  const parts = previewMovement(g, piece.movement, origin);
  const marks = new Map<number, { part: number; step: number }>();
  // Group components by kind so compound pieces show e.g. "Queen part" vs "Knight part".
  const kindIndex = (i: number) => (parts[i].component.kind === 'slide' ? 0 : parts.some((p) => p.component.kind === 'slide') ? 1 : 0);
  parts.forEach((p, i) => p.targets.forEach((t) => !marks.has(t.sq) && marks.set(t.sq, { part: kindIndex(i), step: t.step })));
  const cells = [];
  for (let y = 0; y < g.ranks; y++) {
    for (let x = 0; x < g.files; x++) {
      const sq = squareOf(g, x, g.ranks - 1 - y);
      const m = marks.get(sq);
      cells.push(
        <div key={sq} className={`mini-sq ${(fileOf(g, sq) + rankOf(g, sq)) % 2 === 1 ? 'light' : 'dark'}`}>
          {sq === origin && <PieceSvg pieceId={piece.id} color={0} className="mini-piece" />}
          {m && <span className={`mini-mark ${PART_CLASS[m.part]}`} style={{ animationDelay: `${m.step * 70 + m.part * 250}ms` }} />}
        </div>,
      );
    }
  }
  return (
    <div className={`mini-board board theme-${theme}`} style={{ gridTemplateColumns: `repeat(${g.files}, 1fr)` }} aria-label={`${piece.name} movement diagram`}>
      {cells}
    </div>
  );
}
