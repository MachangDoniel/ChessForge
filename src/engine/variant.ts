import type { BoardGeometry } from './geometry';
import { PIECES, type PieceDefinition, type PieceId } from './pieces';

export interface CastlingSideRule {
  /** FEN letter for this right from White's perspective ('K' = kingside, 'Q' = queenside). */
  readonly fen: string;
  readonly rookFile: number;
  readonly kingToFile: number;
  readonly rookToFile: number;
}

export interface CastlingRule {
  readonly kingFile: number;
  readonly sides: readonly CastlingSideRule[];
}

export interface VariantRules {
  readonly castling: CastlingRule | null;
  readonly enPassant: boolean;
  readonly fiftyMoveRule: boolean;
  /** Number of occurrences of a position that draws the game (3 = threefold repetition). */
  readonly repetitionCount: number;
}

export interface InstructionBlock {
  readonly heading: string;
  readonly body: string;
}

export interface VariantDefinition {
  readonly id: string;
  readonly name: string;
  readonly tagline: string;
  readonly geometry: BoardGeometry;
  /** Army roster: every piece type that can appear (including via promotion). */
  readonly pieces: readonly PieceId[];
  readonly startFen: string;
  /** Piece types a pawn may promote to, in dialog order. */
  readonly promotion: readonly PieceId[];
  readonly rules: VariantRules;
  readonly instructions: readonly InstructionBlock[];
  readonly featuredPiece?: PieceId;
  readonly difficulty: 'Familiar' | 'Moderate' | 'Wild';
  /** Player-made pieces used by this variant (ids start with "cp-"). Built-ins come from PIECES. */
  readonly customPieces?: readonly PieceDefinition[];
}

/** The definition of a piece in a variant: one of its custom pieces, else a built-in. */
export function resolvePiece(def: VariantDefinition, id: PieceId): PieceDefinition | undefined {
  return def.customPieces?.find((p) => p.id === id) ?? (Object.hasOwn(PIECES, id) ? PIECES[id] : undefined);
}

export const STANDARD_CASTLING: CastlingRule = Object.freeze({
  kingFile: 4,
  sides: Object.freeze([
    Object.freeze({ fen: 'K', rookFile: 7, kingToFile: 6, rookToFile: 5 }),
    Object.freeze({ fen: 'Q', rookFile: 0, kingToFile: 2, rookToFile: 3 }),
  ]),
});

export const STANDARD_RULES: VariantRules = Object.freeze({
  castling: STANDARD_CASTLING,
  enPassant: true,
  fiftyMoveRule: true,
  repetitionCount: 3,
});
