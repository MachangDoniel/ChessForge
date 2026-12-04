/**
 * Generic, data-driven movement model. Every piece — standard or fairy — is described as a list of
 * movement components. The engine never special-cases a piece by name.
 */

/** [fileDelta, rankDelta] from White's point of view. Mirrored (rankDelta negated) for Black. */
export type Vector = readonly [number, number];

export type MoveMode = 'move+capture' | 'move-only' | 'capture-only';

export interface LeapComponent {
  readonly kind: 'leap';
  readonly vectors: readonly Vector[];
  readonly mode: MoveMode;
}

export interface SlideComponent {
  readonly kind: 'slide';
  readonly vectors: readonly Vector[];
  /** Maximum number of steps; undefined = unlimited. */
  readonly maxRange?: number;
  readonly mode: MoveMode;
}

export type MoveComponent = LeapComponent | SlideComponent;
/** A compound movement is simply a list of components. */
export type Movement = readonly MoveComponent[];

export const ORTHOGONAL: readonly Vector[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const DIAGONAL: readonly Vector[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
export const ALL_DIRECTIONS: readonly Vector[] = [...ORTHOGONAL, ...DIAGONAL];
export const KNIGHT_JUMPS: readonly Vector[] = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];

export function slide(vectors: readonly Vector[], opts: { maxRange?: number; mode?: MoveMode } = {}): Movement {
  return [{ kind: 'slide', vectors, maxRange: opts.maxRange, mode: opts.mode ?? 'move+capture' }];
}

export function leap(vectors: readonly Vector[], opts: { mode?: MoveMode } = {}): Movement {
  return [{ kind: 'leap', vectors, mode: opts.mode ?? 'move+capture' }];
}

/** Combines several movements into one compound movement (e.g. Amazon = Queen + Knight). */
export function compound(...movements: Movement[]): Movement {
  return movements.flat();
}

export const canMove = (mode: MoveMode): boolean => mode !== 'capture-only';
export const canCapture = (mode: MoveMode): boolean => mode !== 'move-only';
