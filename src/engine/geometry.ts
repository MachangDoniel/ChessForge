/** Board dimensions. The MVP only instantiates 8×8, but nothing else in the engine assumes it. */
export interface BoardGeometry {
  readonly files: number;
  readonly ranks: number;
}

export const STANDARD_GEOMETRY: BoardGeometry = Object.freeze({ files: 8, ranks: 8 });

export type Square = number;

export const squareOf = (g: BoardGeometry, file: number, rank: number): Square => rank * g.files + file;
export const fileOf = (g: BoardGeometry, sq: Square): number => sq % g.files;
export const rankOf = (g: BoardGeometry, sq: Square): number => Math.floor(sq / g.files);
export const onBoard = (g: BoardGeometry, file: number, rank: number): boolean =>
  file >= 0 && file < g.files && rank >= 0 && rank < g.ranks;
export const squareCount = (g: BoardGeometry): number => g.files * g.ranks;

const FILE_LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export function squareName(g: BoardGeometry, sq: Square): string {
  return FILE_LETTERS[fileOf(g, sq)] + String(rankOf(g, sq) + 1);
}

export function parseSquare(g: BoardGeometry, name: string): Square | null {
  const m = /^([a-z])(\d+)$/.exec(name);
  if (!m) return null;
  const file = FILE_LETTERS.indexOf(m[1]);
  const rank = Number(m[2]) - 1;
  return onBoard(g, file, rank) ? squareOf(g, file, rank) : null;
}

export const isLightSquare = (g: BoardGeometry, sq: Square): boolean => (fileOf(g, sq) + rankOf(g, sq)) % 2 === 1;
