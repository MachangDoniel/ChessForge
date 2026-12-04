/**
 * Player-made pieces and variants (ChessForge Pro). Pure: no DOM, so the AI worker and the
 * multiplayer server use the same code to rebuild and check them.
 *
 * A custom piece is built from "move blocks" (slide like a rook, jump like a knight, ...), each
 * of which maps one-to-one onto the engine's slide/leap movement components.
 */
import { compileVariant } from '../engine/compile';
import { STANDARD_GEOMETRY, squareOf } from '../engine/geometry';
import { ALL_DIRECTIONS, DIAGONAL, KNIGHT_JUMPS, ORTHOGONAL, leap, slide, type Movement, type Vector } from '../engine/movement';
import { PIECES, type PieceDefinition } from '../engine/pieces';
import { Position } from '../engine/position';
import { validateVariant } from '../engine/validate';
import { STANDARD_RULES, resolvePiece, type VariantDefinition } from '../engine/variant';

/** All 8 symmetric versions of a leap (a, b). */
function jumps(a: number, b: number): Vector[] {
  const out: Vector[] = [];
  for (const [x, y] of [[a, b], [b, a]]) for (const sx of [1, -1]) for (const sy of [1, -1]) out.push([x * sx, y * sy]);
  return [...new Map(out.map((v) => [v.join(','), v as Vector])).values()];
}

export interface MoveBlock {
  readonly id: string;
  readonly label: string;
  /** Plain-language sentence used in the piece's description. */
  readonly explain: string;
  /** Slides can be limited to a number of squares. */
  readonly ranged: boolean;
  readonly build: (range?: number) => Movement;
}

export const MOVE_BLOCKS: readonly MoveBlock[] = [
  { id: 'rook', label: 'Straight lines', explain: 'slides straight (like a rook)', ranged: true, build: (r) => slide(ORTHOGONAL, { maxRange: r }) },
  { id: 'bishop', label: 'Diagonals', explain: 'slides diagonally (like a bishop)', ranged: true, build: (r) => slide(DIAGONAL, { maxRange: r }) },
  { id: 'king', label: 'One step any way', explain: 'steps one square in any direction', ranged: false, build: () => leap(ALL_DIRECTIONS) },
  { id: 'knight', label: 'Knight jump (1-2)', explain: 'jumps like a knight', ranged: false, build: () => leap(KNIGHT_JUMPS) },
  { id: 'camel', label: 'Camel jump (1-3)', explain: 'jumps 1 and 3 squares (camel)', ranged: false, build: () => leap(jumps(1, 3)) },
  { id: 'zebra', label: 'Zebra jump (2-3)', explain: 'jumps 2 and 3 squares (zebra)', ranged: false, build: () => leap(jumps(2, 3)) },
  { id: 'dabbaba', label: 'Jump 2 straight', explain: 'jumps two squares straight', ranged: false, build: () => leap(jumps(0, 2)) },
  { id: 'alfil', label: 'Jump 2 diagonal', explain: 'jumps two squares diagonally', ranged: false, build: () => leap(jumps(2, 2)) },
];

export interface PieceBlockSpec {
  readonly block: string;
  /** For slides: max squares (1–7); undefined = any distance. */
  readonly range?: number;
}

export interface CustomPieceSpec {
  readonly id: string;
  readonly name: string;
  readonly letter: string;
  /** Built-in shape to draw it with. */
  readonly look: string;
  readonly blocks: readonly PieceBlockSpec[];
}

export const PIECE_LOOKS = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const;
/** Letters taken by built-in pieces; a custom piece needs a different one. */
export const RESERVED_LETTERS = new Set(Object.values(PIECES).map((p) => p.letter));
export const FREE_LETTERS = [...'DEFGHIJLOSTUVWXYZ'].filter((l) => !RESERVED_LETTERS.has(l));

/** Rough material value from mobility on an empty board (knight ≈ 3, rook ≈ 5, queen ≈ 9). */
export function estimateValue(movement: Movement): number {
  const g = STANDARD_GEOMETRY;
  let total = 0;
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const seen = new Set<number>();
      for (const c of movement) {
        const max = c.kind === 'leap' ? 1 : (c.maxRange ?? 8);
        for (const [df, dr] of c.vectors) {
          for (let s = 1, x = f + df, y = r + dr; s <= max && x >= 0 && x < 8 && y >= 0 && y < 8; s++, x += df, y += dr) seen.add(squareOf(g, x, y));
        }
      }
      total += seen.size;
    }
  }
  const mobility = total / 64;
  return Math.max(100, Math.round((60 * mobility * (1 - Math.max(0, mobility - 8) * 0.012)) / 10) * 10);
}

export function describeBlocks(blocks: readonly PieceBlockSpec[]): string {
  const parts = blocks.map((b) => {
    const mb = MOVE_BLOCKS.find((m) => m.id === b.block)!;
    return mb.ranged && b.range ? `${mb.explain}, up to ${b.range} square${b.range > 1 ? 's' : ''}` : mb.explain;
  });
  if (parts.length === 0) return 'Cannot move.';
  const text = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}`;
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

export class CustomError extends Error {}

/** Builds the engine piece from an editor spec, or throws a CustomError with a readable reason. */
export function buildPiece(spec: CustomPieceSpec): PieceDefinition {
  const name = spec.name.trim();
  if (!/^cp-[a-z0-9]{4,16}$/.test(spec.id)) throw new CustomError('Invalid piece id.');
  if (name.length < 2 || name.length > 20) throw new CustomError('Give the piece a name of 2 to 20 characters.');
  if (!FREE_LETTERS.includes(spec.letter)) throw new CustomError(`Pick a letter that no standard piece uses (${FREE_LETTERS.join(' ')}).`);
  if (!PIECE_LOOKS.includes(spec.look as (typeof PIECE_LOOKS)[number])) throw new CustomError('Pick a look for the piece.');
  if (spec.blocks.length === 0) throw new CustomError('Add at least one way to move.');
  const movement: Movement = spec.blocks.flatMap((b) => {
    const mb = MOVE_BLOCKS.find((m) => m.id === b.block);
    if (!mb) throw new CustomError(`Unknown move "${b.block}".`);
    if (b.range !== undefined && (!mb.ranged || !Number.isInteger(b.range) || b.range < 1 || b.range > 7)) throw new CustomError('Slide range must be 1 to 7.');
    return mb.build(b.range);
  });
  return {
    id: spec.id, name, letter: spec.letter, look: spec.look, movement, traits: {},
    value: estimateValue(movement), description: describeBlocks(spec.blocks),
  };
}

// ---------------------------------------------------------------------------------------------
// Untrusted input (share links, the multiplayer server): strict shape checks before the engine.

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

function parseMovement(v: unknown): Movement {
  if (!Array.isArray(v) || v.length === 0 || v.length > 12) throw new CustomError('Bad movement.');
  return v.map((c) => {
    if (!isObj(c) || (c.kind !== 'leap' && c.kind !== 'slide')) throw new CustomError('Bad movement.');
    if (!['move+capture', 'move-only', 'capture-only'].includes(c.mode as string)) throw new CustomError('Bad movement mode.');
    if (!Array.isArray(c.vectors) || c.vectors.length === 0 || c.vectors.length > 16) throw new CustomError('Bad movement vectors.');
    const vectors = c.vectors.map((vec) => {
      if (!Array.isArray(vec) || vec.length !== 2 || !int(vec[0], -7, 7) || !int(vec[1], -7, 7) || (vec[0] === 0 && vec[1] === 0)) throw new CustomError('Bad vector.');
      return [vec[0], vec[1]] as Vector;
    });
    const mode = c.mode as 'move+capture';
    if (c.kind === 'leap') return { kind: 'leap' as const, vectors, mode };
    if (c.maxRange !== undefined && !int(c.maxRange, 1, 7)) throw new CustomError('Bad slide range.');
    return { kind: 'slide' as const, vectors, mode, maxRange: c.maxRange as number | undefined };
  });
}

/**
 * Longest description a shared piece may carry. describeBlocks() generates up to ~300 characters
 * for a piece using every move block with ranges, so this must stay above that (see tests).
 */
export const MAX_PIECE_DESCRIPTION = 500;

function parseCustomPiece(v: unknown): PieceDefinition {
  if (!isObj(v)) throw new CustomError('Bad custom piece.');
  const label = str(v.name, 40) ? `"${v.name}"` : 'A custom piece';
  if (!str(v.id, 20)) throw new CustomError(`${label} has an invalid id.`);
  if (!str(v.name, 20)) throw new CustomError(`${label}: the name must be at most 20 characters.`);
  if (!str(v.letter, 1)) throw new CustomError(`${label} needs a single-letter symbol.`);
  if (!str(v.look, 10)) throw new CustomError(`${label} has an invalid look.`);
  if (!str(v.description, MAX_PIECE_DESCRIPTION)) throw new CustomError(`${label} has a description that is too long.`);
  if (!FREE_LETTERS.includes(v.letter)) throw new CustomError('Custom piece letter is taken.');
  if (!PIECE_LOOKS.includes(v.look as (typeof PIECE_LOOKS)[number])) throw new CustomError('Bad piece look.');
  const movement = parseMovement(v.movement);
  return { id: v.id, name: v.name, letter: v.letter, look: v.look, description: v.description, movement, traits: {}, value: estimateValue(movement) };
}

/** Extra checks a hand-made start position needs beyond validateVariant. */
function checkStartPosition(def: VariantDefinition): void {
  const cv = compileVariant(def);
  const pos = Position.fromFen(cv, def.startFen);
  const g = def.geometry;
  for (const color of [0, 1] as const) {
    const kings = pos.board.filter((p) => p !== 0 && Math.abs(p) === cv.royalCode && (p > 0 ? 0 : 1) === color).length;
    if (kings !== 1) throw new CustomError(`${color === 0 ? 'White' : 'Black'} needs exactly one king.`);
  }
  if (pos.inCheck(0) || pos.inCheck(1)) throw new CustomError('A king starts in check. Move the pieces apart.');
  for (let sq = 0; sq < pos.board.length; sq++) {
    const p = pos.board[sq];
    if (p === 0 || !cv.pieces[Math.abs(p)].def.traits.pawn) continue;
    const rank = Math.floor(sq / g.files);
    if (rank === 0 || rank === g.ranks - 1) throw new CustomError('Pawns cannot start on the first or last rank.');
  }
}

/** Engine wording → words a player understands. */
function friendly(message: string): string {
  const m = message.replace(/^Variant "[^"]*": /, '').replace(/^invalid start position: /, '');
  if (/royal/.test(m)) return 'Each side needs exactly one king.';
  if (/castling needs/.test(m)) return 'Castling needs rooks in the army. Add rooks or turn castling off.';
  if (/pawns need promotion/.test(m)) return 'Pawns need at least one piece to promote to.';
  if (/duplicate piece letter/.test(m)) return 'Two pieces use the same letter. Give each piece its own letter.';
  return m.charAt(0).toUpperCase() + m.slice(1);
}

/** Validates a full custom variant (built in the editor or received from someone else). */
export function checkCustomVariant(def: VariantDefinition): void {
  if (!/^custom-[a-z0-9]{4,16}$/.test(def.id)) throw new CustomError('Invalid variant id.');
  for (const id of def.pieces) if (!resolvePiece(def, id)) throw new CustomError(`Unknown piece "${id}".`);
  try {
    validateVariant(def);
  } catch (e) {
    throw new CustomError(friendly((e as Error).message));
  }
  checkStartPosition(def);
}

/** Parses untrusted JSON (a share link or a network message) into a checked variant. */
export function parseCustomVariant(json: unknown): VariantDefinition {
  if (!isObj(json)) throw new CustomError('Not a ChessForge game.');
  const j = json;
  if (!str(j.id, 30) || !str(j.name, 40) || !str(j.startFen, 200)) throw new CustomError('Missing name or position.');
  if (!Array.isArray(j.pieces) || j.pieces.length < 1 || j.pieces.length > 20 || !j.pieces.every((p) => str(p, 20))) throw new CustomError('Bad army.');
  if (!Array.isArray(j.promotion) || j.promotion.length > 20 || !j.promotion.every((p) => str(p, 20))) throw new CustomError('Bad promotion list.');
  const customPieces = Array.isArray(j.customPieces) ? j.customPieces.slice(0, 12).map(parseCustomPiece) : [];
  const rules = isObj(j.rules) ? j.rules : {};
  const def: VariantDefinition = {
    id: j.id,
    name: j.name.trim() || 'Custom game',
    tagline: str(j.tagline, 120) ? j.tagline : 'A custom ChessForge game.',
    geometry: STANDARD_GEOMETRY,
    pieces: j.pieces as string[],
    startFen: j.startFen,
    promotion: j.promotion as string[],
    rules: {
      castling: rules.castling ? STANDARD_RULES.castling : null,
      enPassant: rules.enPassant === true,
      fiftyMoveRule: rules.fiftyMoveRule !== false,
      repetitionCount: 3,
    },
    instructions: [{ heading: 'Custom game', body: 'Made with the ChessForge setup editor. Checkmate the enemy king to win.' }],
    featuredPiece: customPieces[0]?.id,
    difficulty: 'Wild',
    customPieces,
  };
  checkCustomVariant(def);
  return def;
}
