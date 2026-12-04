/**
 * Moves are packed into a single 31-bit integer for speed:
 *   bits 0-7  from square, bits 8-15 to square, bits 16-20 promotion piece code (or castle side index),
 *   bits 21-24 flags. Supports boards up to 256 squares.
 */
export type Move = number;

export const FLAG_DOUBLE = 1;
export const FLAG_EP = 2;
export const FLAG_CASTLE = 4;
export const FLAG_PROMO = 8;

export const NO_MOVE = 0;

export const encodeMove = (from: number, to: number, extra = 0, flags = 0): Move =>
  from | (to << 8) | (extra << 16) | (flags << 21);
export const moveFrom = (m: Move): number => m & 0xff;
export const moveTo = (m: Move): number => (m >>> 8) & 0xff;
/** Promotion piece code (when FLAG_PROMO) or castling side index (when FLAG_CASTLE). */
export const moveExtra = (m: Move): number => (m >>> 16) & 0x1f;
export const moveFlags = (m: Move): number => (m >>> 21) & 0xf;
export const isPromotion = (m: Move): boolean => (moveFlags(m) & FLAG_PROMO) !== 0;
export const isCastle = (m: Move): boolean => (moveFlags(m) & FLAG_CASTLE) !== 0;
export const isEnPassant = (m: Move): boolean => (moveFlags(m) & FLAG_EP) !== 0;
