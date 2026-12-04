import { fileOf, onBoard, rankOf, squareCount, squareOf, type BoardGeometry } from './geometry';
import { canCapture, canMove, type Vector } from './movement';
import type { PawnTraits, PieceDefinition } from './pieces';
import { resolvePiece, type VariantDefinition } from './variant';
import { mulberry32 } from './util';

export const WHITE = 0;
export const BLACK = 1;
export type Color = 0 | 1;

/** A precomputed line of target squares from one origin, in order of distance. */
export interface Ray {
  readonly sqs: Int16Array;
  readonly move: boolean;
  readonly capture: boolean;
}

/**
 * Reverse-attack direction: walking from a target square along this direction, the first piece met
 * attacks the target iff `limits[type] >= distance`. Built by merging the capture vectors of every
 * piece type in the variant, so compound pieces need no special handling.
 */
export interface AttackDir {
  readonly limits: Int8Array;
  readonly rays: readonly Int16Array[];
}

export interface CompiledPiece {
  readonly code: number;
  readonly def: PieceDefinition;
  readonly royal: boolean;
  readonly pawn: PawnTraits | null;
  /** moveRays[color][square] → rays. */
  readonly moveRays: readonly [Ray[][], Ray[][]];
  /** Mirrored move-only leap vectors (pawn pushes), per colour, used for the double step. */
  readonly pushVectors: readonly [Vector[], Vector[]];
  /** Number of reachable squares on an empty board, per square (White's perspective). */
  readonly mobility: Int8Array;
  /**
   * True when two movement components can reach the same square (e.g. a rook slide plus a king
   * step). Move generation must then de-duplicate, or the same move would be produced twice.
   */
  readonly overlapping: boolean;
}

export interface CompiledCastleSide {
  readonly right: number;
  readonly fen: string;
  readonly index: number;
  readonly kingFrom: number;
  readonly kingTo: number;
  readonly rookFrom: number;
  readonly rookTo: number;
  /** Squares that must be empty (excluding the castling king and rook). */
  readonly mustBeEmpty: readonly number[];
  /** Squares the king stands on or passes through; none may be attacked. */
  readonly kingPath: readonly number[];
}

export interface Zobrist {
  readonly pieceLo: Int32Array;
  readonly pieceHi: Int32Array;
  readonly sideLo: number;
  readonly sideHi: number;
  readonly castleLo: Int32Array;
  readonly castleHi: Int32Array;
  readonly epLo: Int32Array;
  readonly epHi: Int32Array;
}

export interface CompiledVariant {
  readonly def: VariantDefinition;
  readonly geometry: BoardGeometry;
  readonly nsq: number;
  /** Indexed by piece code (1..n); index 0 unused. */
  readonly pieces: readonly CompiledPiece[];
  readonly codeByLetter: Readonly<Record<string, number>>;
  readonly codeById: Readonly<Record<string, number>>;
  readonly royalCode: number;
  readonly rookCode: number;
  readonly attackDirs: readonly [AttackDir[], AttackDir[]];
  readonly promotionCodes: readonly number[];
  /** Absolute rank index on which each colour's pawns promote. */
  readonly lastRank: readonly [number, number];
  readonly castling: readonly [CompiledCastleSide[], CompiledCastleSide[]];
  /** castling &= castleMask[from] & castleMask[to] on every move. */
  readonly castleMask: Uint8Array;
  readonly zobrist: Zobrist;
}

export const zobristPieceIndex = (nsq: number, code: number, color: number, sq: number): number =>
  (code * 2 + color) * nsq + sq;

const mirror = (v: Vector, color: Color): Vector => (color === WHITE ? v : [v[0], -v[1]]);

function buildRay(g: BoardGeometry, from: number, v: Vector, max: number): Int16Array {
  const out: number[] = [];
  let f = fileOf(g, from) + v[0];
  let r = rankOf(g, from) + v[1];
  while (out.length < max && onBoard(g, f, r)) {
    out.push(squareOf(g, f, r));
    f += v[0];
    r += v[1];
  }
  return Int16Array.from(out);
}

function compilePiece(g: BoardGeometry, def: PieceDefinition, code: number): CompiledPiece {
  const nsq = squareCount(g);
  const moveRays: [Ray[][], Ray[][]] = [[], []];
  const pushVectors: [Vector[], Vector[]] = [[], []];
  for (const color of [WHITE, BLACK] as Color[]) {
    for (let sq = 0; sq < nsq; sq++) {
      const rays: Ray[] = [];
      for (const comp of def.movement) {
        const max = comp.kind === 'leap' ? 1 : (comp.maxRange ?? 1024);
        for (const v of comp.vectors) {
          const sqs = buildRay(g, sq, mirror(v, color), max);
          if (sqs.length) rays.push({ sqs, move: canMove(comp.mode), capture: canCapture(comp.mode) });
        }
      }
      moveRays[color].push(rays);
    }
    for (const comp of def.movement) {
      if (comp.kind === 'leap' && comp.mode === 'move-only') {
        for (const v of comp.vectors) pushVectors[color].push(mirror(v, color));
      }
    }
  }
  const mobility = new Int8Array(nsq);
  let overlapping = false;
  for (let sq = 0; sq < nsq; sq++) {
    const seen = new Set<number>();
    for (const color of [WHITE, BLACK] as Color[]) {
      const colorSeen = new Set<number>();
      let colorTotal = 0;
      for (const ray of moveRays[color][sq]) for (const t of ray.sqs) { colorSeen.add(t); colorTotal++; }
      if (colorSeen.size < colorTotal) overlapping = true;
    }
    for (const ray of moveRays[WHITE][sq]) for (const t of ray.sqs) seen.add(t);
    mobility[sq] = seen.size;
  }
  return {
    code, def, royal: !!def.traits.royal, pawn: def.traits.pawn ?? null, moveRays, pushVectors, mobility, overlapping,
  };
}

function compileAttackDirs(g: BoardGeometry, pieces: CompiledPiece[], color: Color): AttackDir[] {
  const nsq = squareCount(g);
  const byKey = new Map<string, { v: Vector; limits: Int8Array }>();
  for (const p of pieces) {
    if (!p) continue;
    for (const comp of p.def.movement) {
      if (!canCapture(comp.mode)) continue;
      const lim = comp.kind === 'leap' ? 1 : Math.min(comp.maxRange ?? 127, 127);
      for (const v0 of comp.vectors) {
        const v = mirror(v0, color);
        const rev: Vector = [-v[0], -v[1]];
        const key = `${rev[0]},${rev[1]}`;
        let entry = byKey.get(key);
        if (!entry) {
          entry = { v: rev, limits: new Int8Array(pieces.length) };
          byKey.set(key, entry);
        }
        entry.limits[p.code] = Math.max(entry.limits[p.code], lim);
      }
    }
  }
  return [...byKey.values()].map(({ v, limits }) => {
    const maxLim = Math.max(...limits);
    const rays: Int16Array[] = [];
    for (let sq = 0; sq < nsq; sq++) rays.push(buildRay(g, sq, v, maxLim));
    return { limits, rays };
  });
}

function int32(rand: () => number): number {
  return (rand() * 4294967296) | 0;
}

function compileZobrist(g: BoardGeometry, codes: number, seed: number): Zobrist {
  const nsq = squareCount(g);
  const rand = mulberry32(seed);
  const n = (codes + 1) * 2 * nsq;
  const fill = (len: number) => Int32Array.from({ length: len }, () => int32(rand));
  return {
    pieceLo: fill(n), pieceHi: fill(n),
    sideLo: int32(rand), sideHi: int32(rand),
    castleLo: fill(256), castleHi: fill(256),
    epLo: fill(g.files), epHi: fill(g.files),
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Turns an immutable variant definition into fast lookup tables used by move generation and search. */
export function compileVariant(def: VariantDefinition): CompiledVariant {
  const g = def.geometry;
  const nsq = squareCount(g);
  if (nsq > 256) throw new Error('Boards larger than 256 squares are not supported');
  const pieces: CompiledPiece[] = [undefined as unknown as CompiledPiece];
  const codeByLetter: Record<string, number> = {};
  const codeById: Record<string, number> = {};
  def.pieces.forEach((id, i) => {
    const pd = resolvePiece(def, id);
    if (!pd) throw new Error(`Unknown piece "${id}" in variant ${def.id}`);
    const code = i + 1;
    pieces.push(compilePiece(g, pd, code));
    codeByLetter[pd.letter] = code;
    codeById[id] = code;
  });
  if (pieces.length > 31) throw new Error('Too many piece types');

  const royal = pieces.filter((p) => p && p.royal);
  if (royal.length !== 1) throw new Error(`Variant ${def.id} must have exactly one royal piece type`);
  const rook = pieces.find((p) => p && p.def.traits.castler === 'rook');

  const castling: [CompiledCastleSide[], CompiledCastleSide[]] = [[], []];
  const castleMask = new Uint8Array(nsq).fill(0xff);
  const rule = def.rules.castling;
  if (rule) {
    for (const color of [WHITE, BLACK] as Color[]) {
      const home = color === WHITE ? 0 : g.ranks - 1;
      const kingFrom = squareOf(g, rule.kingFile, home);
      rule.sides.forEach((side, index) => {
        const right = 1 << (color * 4 + index);
        const kingTo = squareOf(g, side.kingToFile, home);
        const rookFrom = squareOf(g, side.rookFile, home);
        const rookTo = squareOf(g, side.rookToFile, home);
        const lo = Math.min(rule.kingFile, side.kingToFile, side.rookFile, side.rookToFile);
        const hi = Math.max(rule.kingFile, side.kingToFile, side.rookFile, side.rookToFile);
        const mustBeEmpty: number[] = [];
        for (let f = lo; f <= hi; f++) {
          const sq = squareOf(g, f, home);
          if (sq !== kingFrom && sq !== rookFrom) mustBeEmpty.push(sq);
        }
        const kingPath: number[] = [];
        const step = Math.sign(side.kingToFile - rule.kingFile);
        for (let f = rule.kingFile; ; f += step) {
          kingPath.push(squareOf(g, f, home));
          if (f === side.kingToFile || step === 0) break;
        }
        castling[color].push({
          right, fen: color === WHITE ? side.fen.toUpperCase() : side.fen.toLowerCase(), index,
          kingFrom, kingTo, rookFrom, rookTo, mustBeEmpty, kingPath,
        });
        castleMask[kingFrom] &= ~right;
        castleMask[rookFrom] &= ~right;
      });
    }
  }

  return {
    def, geometry: g, nsq, pieces, codeByLetter, codeById,
    royalCode: royal[0].code,
    rookCode: rook ? rook.code : 0,
    attackDirs: [compileAttackDirs(g, pieces, WHITE), compileAttackDirs(g, pieces, BLACK)],
    promotionCodes: def.promotion.map((id) => codeById[id]),
    lastRank: [g.ranks - 1, 0],
    castling,
    castleMask,
    zobrist: compileZobrist(g, pieces.length, hashString(def.id)),
  };
}
