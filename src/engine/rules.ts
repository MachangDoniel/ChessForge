import { BLACK, WHITE, type Color } from './compile';
import { isLightSquare } from './geometry';
import type { Position } from './position';

export type ResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'repetition'
  | 'fifty-move'
  | 'insufficient-material'
  | 'timeout'
  | 'timeout-vs-insufficient-material'
  | 'resignation'
  | 'agreement';

export interface GameResult {
  /** Winning colour, or null for a draw. */
  readonly winner: Color | null;
  readonly reason: ResultReason;
}

interface Material {
  pawnsOrMajors: number;
  minors: number;
  colorBoundSquares: Set<boolean>;
  colorBoundOnly: boolean;
}

function materialOf(pos: Position, color: Color): Material {
  const sign = color === WHITE ? 1 : -1;
  const m: Material = { pawnsOrMajors: 0, minors: 0, colorBoundSquares: new Set(), colorBoundOnly: true };
  for (let sq = 0; sq < pos.cv.nsq; sq++) {
    const code = pos.board[sq] * sign;
    if (code <= 0) continue;
    const p = pos.cv.pieces[code];
    if (p.royal) continue;
    if (p.pawn || !p.def.traits.insufficientAlone) {
      m.pawnsOrMajors++;
      m.colorBoundOnly = false;
    } else {
      m.minors++;
      if (p.def.traits.colorBound) m.colorBoundSquares.add(isLightSquare(pos.cv.geometry, sq));
      else m.colorBoundOnly = false;
    }
  }
  return m;
}

/** Neither side can possibly checkmate (dead position, conservative detection). */
export function isInsufficientMaterial(pos: Position): boolean {
  const w = materialOf(pos, WHITE);
  const b = materialOf(pos, BLACK);
  if (w.pawnsOrMajors || b.pawnsOrMajors) return false;
  const minors = w.minors + b.minors;
  if (minors <= 1) return true;
  if (w.colorBoundOnly && b.colorBoundOnly) {
    const squares = new Set([...w.colorBoundSquares, ...b.colorBoundSquares]);
    return squares.size === 1;
  }
  return false;
}

/** Could `color` ever deliver mate? Used to turn a timeout into a draw. */
export function hasMatingMaterial(pos: Position, color: Color): boolean {
  const own = materialOf(pos, color);
  const opp = materialOf(pos, (color ^ 1) as Color);
  if (own.pawnsOrMajors) return true;
  if (own.minors === 0) return false;
  if (own.minors === 1) return opp.pawnsOrMajors + opp.minors > 0;
  return !(own.colorBoundOnly && own.colorBoundSquares.size === 1);
}

/** Result determined by the board alone (mate, stalemate, draw rules), or null if the game goes on. */
export function boardResult(pos: Position): GameResult | null {
  const rules = pos.cv.def.rules;
  if (!pos.hasLegalMove()) {
    return pos.inCheck() ? { winner: (pos.side ^ 1) as Color, reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  }
  if (isInsufficientMaterial(pos)) return { winner: null, reason: 'insufficient-material' };
  if (rules.fiftyMoveRule && pos.halfmove >= 100) return { winner: null, reason: 'fifty-move' };
  if (rules.repetitionCount > 0 && pos.repetitions() + 1 >= rules.repetitionCount) return { winner: null, reason: 'repetition' };
  return null;
}

export function timeoutResult(pos: Position, flagged: Color): GameResult {
  const other = (flagged ^ 1) as Color;
  return hasMatingMaterial(pos, other)
    ? { winner: other, reason: 'timeout' }
    : { winner: null, reason: 'timeout-vs-insufficient-material' };
}
