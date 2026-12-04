import { memo, type ReactNode } from 'react';
import { useSettings } from '../../state/settings';
import { PIECE_SETS, pieceSetOf } from '../themes';

/**
 * Original ChessForge piece set (100×100 viewBox), drawn in a classic tournament style.
 * Hybrid pieces are a single merged silhouette, so each one reads as "knight + something":
 *   Amazon     = knight head wearing a queen's crown      (queen + knight moves)
 *   Archbishop = knight head wearing a bishop's mitre     (bishop + knight moves)
 *   Chancellor = knight head rising out of a rook tower   (rook + knight moves)
 * Colours come from the selected piece set (src/ui/themes.tsx); the shapes never change.
 */

const KNIGHT_PATH =
  'M30 78 L70 78 C71 62 69 48 64 38 C60 28 54 20 46 17 L44 9 L38 17 C30 22 25 32 21 44 C19 50 21 55 26 55 C31 55 33 52 37 49 C40 48 43 49 44 51 C42 60 34 68 30 78 Z';

function Base() {
  return <path d="M20 90 L80 90 L80 86 C80 81 76 78 71 78 L29 78 C24 78 20 81 20 86 Z" />;
}

/** Eye and nostril, drawn in the contrasting "ink" colour. */
function Face({ eye = 2.6, nostril = 1.6 }: { eye?: number; nostril?: number }) {
  return (
    <>
      <circle cx="41" cy="30" r={eye} fill="var(--ink)" stroke="none" />
      <circle cx="25.5" cy="49" r={nostril} fill="var(--ink)" stroke="none" />
    </>
  );
}

function KnightHead({ dy = 0 }: { dy?: number }) {
  return (
    <g transform={`translate(0 ${dy})`}>
      <path d={KNIGHT_PATH} />
      <Face />
      <path d="M47 19 C57 26 64 40 66 56" fill="none" strokeWidth="2" opacity="0.55" />
    </g>
  );
}

const shapes: Record<string, ReactNode> = {
  pawn: (
    <>
      <path d="M35 78 C35 66 41 58 44 50 L56 50 C59 58 65 66 65 78 Z" />
      <path d="M37 50 C37 46 41 44 50 44 C59 44 63 46 63 50 Z" />
      <circle cx="50" cy="31" r="12.5" />
      <Base />
    </>
  ),
  rook: (
    <>
      <path d="M33 78 L36 44 L64 44 L67 78 Z" />
      <path d="M27 18 L37 18 L37 25 L45 25 L45 18 L55 18 L55 25 L63 25 L63 18 L73 18 L73 36 L66 44 L34 44 L27 36 Z" />
      <Base />
    </>
  ),
  bishop: (
    <>
      <path d="M37 78 C39 66 42 58 43 52 L57 52 C58 58 61 66 63 78 Z" />
      <path d="M36 52 C36 48 40 46 50 46 C60 46 64 48 64 52 Z" />
      <path d="M50 13 C37 25 33 35 36 43 C38 47 62 47 64 43 C67 35 63 25 50 13 Z" />
      <path d="M56 24 L47 34" fill="none" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="50" cy="11" r="4.2" />
      <Base />
    </>
  ),
  knight: (
    <>
      <KnightHead />
      <Base />
    </>
  ),
  queen: (
    <>
      <path d="M35 78 C37 64 39 56 41 48 L59 48 C61 56 63 64 65 78 Z" />
      <path d="M25 24 L35 47 L65 47 L75 24 L62 36 L56 17 L50 33 L44 17 L38 36 Z" />
      <path d="M35 47 C35 51 40 53 50 53 C60 53 65 51 65 47 Z" />
      <circle cx="25" cy="22" r="4.2" />
      <circle cx="44" cy="15" r="4.2" />
      <circle cx="56" cy="15" r="4.2" />
      <circle cx="75" cy="22" r="4.2" />
      <circle cx="50" cy="10" r="4.8" />
      <Base />
    </>
  ),
  king: (
    <>
      <path d="M35 78 C37 64 39 57 41 50 L59 50 C61 57 63 64 65 78 Z" />
      <path d="M28 35 C28 25 40 23 50 31 C60 23 72 25 72 35 C72 43 64 47 60 50 L40 50 C36 47 28 43 28 35 Z" />
      <path d="M36 50 C36 54 41 56 50 56 C59 56 64 54 64 50 Z" />
      <path d="M46.5 6 L53.5 6 L53.5 12 L59 12 L59 18.5 L53.5 18.5 L53.5 30 L46.5 30 L46.5 18.5 L41 18.5 L41 12 L46.5 12 Z" />
      <Base />
    </>
  ),
  amazon: (
    <>
      <KnightHead dy={6} />
      {/* queen's crown on the knight's head */}
      <g transform="rotate(-12 44 22) translate(44 22) scale(1.25) translate(-44 -22)">
        <path d="M31 25 L32 12 L38.5 18.5 L44 7 L49.5 18.5 L56 12 L57 25 Z" />
        <circle cx="32" cy="11" r="3" />
        <circle cx="44" cy="6" r="3.4" />
        <circle cx="56" cy="11" r="3" />
      </g>
      <Base />
    </>
  ),
  archbishop: (
    <>
      <KnightHead dy={6} />
      {/* bishop's mitre on the knight's head */}
      <g transform="rotate(-12 44 22) translate(44 24) scale(1.2) translate(-44 -24)">
        <path d="M44 26 C34 20 33 11 44 2 C55 11 54 20 44 26 Z" />
        <path d="M48.5 8 L40.5 18" fill="none" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="44" cy="1.5" r="3" />
      </g>
      <Base />
    </>
  ),
  chancellor: (
    <>
      {/* knight head rising out of a rook tower */}
      <g transform="translate(19 -4) scale(0.62)">
        <path d={KNIGHT_PATH} />
        <Face eye={3.6} nostril={2.4} />
      </g>
      <path d="M31 78 L34 52 L66 52 L69 78 Z" />
      <path d="M25 38 L35 38 L35 44 L43 44 L43 38 L57 38 L57 44 L65 44 L65 38 L75 38 L75 50 L68 54 L32 54 L25 50 Z" />
      <Base />
    </>
  ),
};

export interface PieceSvgProps {
  pieceId: string;
  /** Custom pieces: the built-in shape to draw, plus the letter shown on a badge. */
  look?: string;
  letter?: string;
  /** 0 = white, 1 = black */
  color: 0 | 1;
  className?: string;
  /** Piece set id; defaults to the one chosen in Settings. */
  set?: string;
}

export const PieceSvg = memo(function PieceSvg({ pieceId, color, className, set, look, letter }: PieceSvgProps) {
  const chosen = useSettings((s) => s.pieceSet);
  const ps = pieceSetOf(set ?? chosen);
  const colors = color === 0 ? ps.white : ps.black;
  const fill = ps.shaded ? `url(#cf-${ps.id}-${color === 0 ? 'w' : 'b'})` : colors[1];
  // The face is drawn in the outline colour on white pieces and in a light tone on black ones.
  const ink = color === 0 ? ps.stroke : ps.white[1];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false" style={{ ['--ink' as string]: ink }}>
      <g fill={fill} stroke={ps.stroke} strokeWidth={ps.strokeWidth} strokeLinejoin="round">
        {shapes[pieceId] ?? shapes[look ?? 'pawn'] ?? shapes.pawn}
      </g>
      {!shapes[pieceId] && letter && (
        <g>
          <circle cx="68" cy="66" r="15" fill="#f3c24f" stroke={ps.stroke} strokeWidth="2.5" />
          <text x="68" y="72" textAnchor="middle" fontSize="18" fontWeight="800" fontFamily="system-ui, sans-serif" fill="#2b1d05">{letter}</text>
        </g>
      )}
    </svg>
  );
});

/** Gradients for every shaded piece set; render once near the app root. */
export function PieceDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        {PIECE_SETS.filter((s) => s.shaded).flatMap((s) =>
          (['w', 'b'] as const).map((side) => {
            const [a, b, c] = side === 'w' ? s.white : s.black;
            return (
              <linearGradient key={`${s.id}-${side}`} id={`cf-${s.id}-${side}`} x1="0" y1="0" x2="0.35" y2="1">
                <stop offset="0" stopColor={a} />
                <stop offset="0.55" stopColor={b} />
                <stop offset="1" stopColor={c} />
              </linearGradient>
            );
          }),
        )}
      </defs>
    </svg>
  );
}

/** Draws a piece from its definition (works for built-in and custom pieces). */
export function PieceIcon({ def, color, className }: { def: { id: string; look?: string; letter: string }; color: 0 | 1; className?: string }) {
  return <PieceSvg pieceId={def.id} look={def.look} letter={def.letter} color={color} className={className} />;
}
