import { ALL_DIRECTIONS, DIAGONAL, KNIGHT_JUMPS, ORTHOGONAL, compound, leap, slide, type Movement } from './movement';
import { deepFreeze } from './util';

export type PieceId = string;

export interface PawnTraits {
  /** Ranks (0-based, from the owner's side) on which a pawn may make a double step. */
  readonly doubleStepRanks: readonly number[];
  readonly enPassant: boolean;
}

export interface PieceTraits {
  /** The piece that must not be left in check; exactly one per side. */
  readonly royal?: boolean;
  /** Participates in castling as the king or as the rook. */
  readonly castler?: 'king' | 'rook';
  /** Pawn-specific rule hooks: double step, en passant, promotion on the last rank. */
  readonly pawn?: PawnTraits;
  /** A lone piece of this kind (plus king) cannot force or help-mate a bare king. */
  readonly insufficientAlone?: boolean;
  /** Piece is confined to one square colour (used for insufficient-material detection). */
  readonly colorBound?: boolean;
}

export interface PieceDefinition {
  readonly id: PieceId;
  readonly name: string;
  /** Single upper-case letter used in FEN and SAN. */
  readonly letter: string;
  readonly movement: Movement;
  /** Material value in centipawns. */
  readonly value: number;
  readonly traits: PieceTraits;
  /** One-line plain-language description of how it moves. */
  readonly description: string;
  /** Display hint for UIs: the built-in piece shape a custom piece is drawn with. */
  readonly look?: string;
}

const QUEEN_MOVES = slide(ALL_DIRECTIONS);
const ROOK_MOVES = slide(ORTHOGONAL);
const BISHOP_MOVES = slide(DIAGONAL);
const KNIGHT_MOVES = leap(KNIGHT_JUMPS);

export const PIECES = deepFreeze({
  king: {
    id: 'king', name: 'King', letter: 'K', value: 0,
    movement: leap(ALL_DIRECTIONS),
    traits: { royal: true, castler: 'king' },
    description: 'Moves one square in any direction. Must never be left in check.',
  },
  queen: {
    id: 'queen', name: 'Queen', letter: 'Q', value: 900,
    movement: QUEEN_MOVES, traits: {},
    description: 'Slides any distance in a straight line or diagonal.',
  },
  rook: {
    id: 'rook', name: 'Rook', letter: 'R', value: 500,
    movement: ROOK_MOVES, traits: { castler: 'rook' },
    description: 'Slides any distance horizontally or vertically.',
  },
  bishop: {
    id: 'bishop', name: 'Bishop', letter: 'B', value: 330,
    movement: BISHOP_MOVES, traits: { insufficientAlone: true, colorBound: true },
    description: 'Slides any distance diagonally.',
  },
  knight: {
    id: 'knight', name: 'Knight', letter: 'N', value: 320,
    movement: KNIGHT_MOVES, traits: { insufficientAlone: true },
    description: 'Jumps in an L-shape: two squares one way, one square sideways. Leaps over pieces.',
  },
  pawn: {
    id: 'pawn', name: 'Pawn', letter: 'P', value: 100,
    movement: compound(leap([[0, 1]], { mode: 'move-only' }), leap([[1, 1], [-1, 1]], { mode: 'capture-only' })),
    traits: { pawn: { doubleStepRanks: [1], enPassant: true } },
    description: 'Moves forward one square (two from its starting rank), captures diagonally forward, promotes on the last rank.',
  },
  amazon: {
    id: 'amazon', name: 'Amazon', letter: 'M', value: 1250,
    movement: compound(QUEEN_MOVES, KNIGHT_MOVES), traits: {},
    description: 'Combines the Queen and the Knight: slides like a queen or jumps like a knight.',
  },
  archbishop: {
    id: 'archbishop', name: 'Archbishop', letter: 'A', value: 720,
    movement: compound(BISHOP_MOVES, KNIGHT_MOVES), traits: {},
    description: 'Combines the Bishop and the Knight: slides diagonally or jumps like a knight.',
  },
  chancellor: {
    id: 'chancellor', name: 'Chancellor', letter: 'C', value: 860,
    movement: compound(ROOK_MOVES, KNIGHT_MOVES), traits: {},
    description: 'Combines the Rook and the Knight: slides orthogonally or jumps like a knight.',
  },
} satisfies Record<string, PieceDefinition>) as Readonly<Record<string, PieceDefinition>>;
