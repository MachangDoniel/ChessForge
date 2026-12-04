import { memo, type ReactNode } from 'react';

/**
 * Original ChessForge piece set (100×100 viewBox). Hybrid pieces reuse the body of their slider
 * part and wear a coloured "knight badge", so players can read them at a glance:
 *   Amazon = Queen body + violet badge · Archbishop = Bishop body + teal badge · Chancellor = Rook body + amber badge.
 */

const STROKE = '#1d1a24';

const KNIGHT_PATH =
  'M30 84 L72 84 L70 70 C75 55 73 38 62 28 L60 16 L53 24 L46 15 L44 28 C36 32 28 42 22 51 C19 56 22 62 28 61 C33 60 37 57 42 55 C40 63 33 72 30 84 Z';

function Base() {
  return (
    <>
      <path d="M24 90 Q24 80 34 79 L66 79 Q76 80 76 90 Z" />
      <rect x="30" y="72" width="40" height="8" rx="3" />
    </>
  );
}

const bodies: Record<string, ReactNode> = {
  pawn: (
    <>
      <path d="M38 72 C38 62 42 54 44 48 L56 48 C58 54 62 62 62 72 Z" />
      <rect x="37" y="43" width="26" height="7" rx="3.5" />
      <circle cx="50" cy="31" r="13" />
      <Base />
    </>
  ),
  rook: (
    <>
      <path d="M34 72 L36 40 L64 40 L66 72 Z" />
      <path d="M28 40 L28 20 L37 20 L37 27 L45 27 L45 20 L55 20 L55 27 L63 27 L63 20 L72 20 L72 40 Z" />
      <Base />
    </>
  ),
  bishop: (
    <>
      <path d="M38 72 C40 62 42 56 43 52 L57 52 C58 56 60 62 62 72 Z" />
      <rect x="36" y="46" width="28" height="7" rx="3.5" />
      <path d="M50 12 C36 24 32 34 35 41 C37 46 63 46 65 41 C68 34 64 24 50 12 Z" />
      <path d="M56 22 L47 33" fill="none" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="11" r="4.5" />
      <Base />
    </>
  ),
  knight: (
    <>
      <path d={KNIGHT_PATH} />
      <circle cx="49" cy="36" r="3" fill={STROKE} stroke="none" />
      <path d="M62 30 C66 40 68 52 66 66" fill="none" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
      <Base />
    </>
  ),
  queen: (
    <>
      <path d="M34 72 C36 60 38 52 40 46 L60 46 C62 52 64 60 66 72 Z" />
      <path d="M26 24 L36 46 L64 46 L74 24 L62 36 L56 18 L50 34 L44 18 L38 36 Z" />
      <rect x="36" y="44" width="28" height="7" rx="3.5" />
      <circle cx="26" cy="22" r="4.5" />
      <circle cx="44" cy="16" r="4.5" />
      <circle cx="56" cy="16" r="4.5" />
      <circle cx="74" cy="22" r="4.5" />
      <circle cx="50" cy="12" r="5" />
      <Base />
    </>
  ),
  king: (
    <>
      <path d="M34 72 C36 60 38 54 40 48 L60 48 C62 54 64 60 66 72 Z" />
      <path d="M28 34 C28 24 40 22 50 30 C60 22 72 24 72 34 C72 42 64 46 60 48 L40 48 C36 46 28 42 28 34 Z" />
      <rect x="36" y="46" width="28" height="7" rx="3.5" />
      <path d="M46 8 L54 8 L54 14 L60 14 L60 21 L54 21 L54 30 L46 30 L46 21 L40 21 L40 14 L46 14 Z" />
      <Base />
    </>
  ),
};

const HYBRID: Record<string, { body: string; gem: string; gemDark: string }> = {
  amazon: { body: 'queen', gem: '#a66bff', gemDark: '#5b2bb5' },
  archbishop: { body: 'bishop', gem: '#2ed3c6', gemDark: '#0d7d75' },
  chancellor: { body: 'rook', gem: '#ffb938', gemDark: '#b36b00' },
};

function KnightBadge({ gem, gemDark }: { gem: string; gemDark: string }) {
  return (
    <g>
      <circle cx="50" cy="62" r="14" fill={gem} stroke={gemDark} strokeWidth="3" />
      <g transform="translate(50 62) scale(0.22) translate(-50 -52)">
        <path d={KNIGHT_PATH} fill="#fff" stroke="none" />
      </g>
      <ellipse cx="45" cy="56" rx="5" ry="3" fill="#fff" opacity="0.45" stroke="none" />
    </g>
  );
}

export interface PieceSvgProps {
  pieceId: string;
  /** 0 = white, 1 = black */
  color: 0 | 1;
  className?: string;
}

export const PieceSvg = memo(function PieceSvg({ pieceId, color, className }: PieceSvgProps) {
  const hybrid = HYBRID[pieceId];
  const bodyId = hybrid ? hybrid.body : pieceId;
  const fill = color === 0 ? 'url(#cf-piece-white)' : 'url(#cf-piece-black)';
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <g fill={fill} stroke={STROKE} strokeWidth="3" strokeLinejoin="round">
        {bodies[bodyId] ?? bodies.pawn}
      </g>
      {/* soft top highlight */}
      <g fill="none" stroke={color === 0 ? '#ffffff' : '#8f8aa8'} strokeWidth="2" opacity={color === 0 ? 0.7 : 0.5} strokeLinecap="round">
        <path d="M33 86 L67 86" />
      </g>
      {hybrid && <KnightBadge gem={hybrid.gem} gemDark={hybrid.gemDark} />}
    </svg>
  );
});

/** Shared gradients; render once near the app root. */
export function PieceDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="cf-piece-white" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f1ece0" />
          <stop offset="1" stopColor="#cfc6b3" />
        </linearGradient>
        <linearGradient id="cf-piece-black" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#5d5870" />
          <stop offset="0.5" stopColor="#363244" />
          <stop offset="1" stopColor="#1c1a26" />
        </linearGradient>
      </defs>
    </svg>
  );
}
