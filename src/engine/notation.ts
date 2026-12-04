import { fileOf, parseSquare, rankOf, squareName } from './geometry';
import { FLAG_CASTLE, FLAG_PROMO, moveExtra, moveFlags, moveFrom, moveTo, type Move } from './move';
import type { Position } from './position';

/** UCI-style long algebraic, e.g. "e2e4", "e7e8m" (promotion letter lower-case). Castling = king move. */
export function moveToUci(pos: Position, m: Move): string {
  const g = pos.cv.geometry;
  let s = squareName(g, moveFrom(m)) + squareName(g, moveTo(m));
  if (moveFlags(m) & FLAG_PROMO) s += pos.cv.pieces[moveExtra(m)].def.letter.toLowerCase();
  return s;
}

export function moveFromUci(pos: Position, uci: string, legal: Move[] = pos.legalMoves()): Move | null {
  const m = /^([a-z]\d+)([a-z]\d+)([a-z]?)$/.exec(uci);
  if (!m) return null;
  const from = parseSquare(pos.cv.geometry, m[1]);
  const to = parseSquare(pos.cv.geometry, m[2]);
  const promo = m[3] ? pos.cv.codeByLetter[m[3].toUpperCase()] ?? -1 : 0;
  return (
    legal.find(
      (mv) => moveFrom(mv) === from && moveTo(mv) === to && (moveFlags(mv) & FLAG_PROMO ? moveExtra(mv) === promo : !promo),
    ) ?? null
  );
}

/** Standard Algebraic Notation using the variant's piece letters. `legal` must be the legal moves of `pos`. */
export function moveToSan(pos: Position, m: Move, legal: Move[] = pos.legalMoves()): string {
  const cv = pos.cv;
  const g = cv.geometry;
  const from = moveFrom(m);
  const to = moveTo(m);
  const flags = moveFlags(m);
  let san: string;
  if (flags & FLAG_CASTLE) {
    const cs = cv.castling[pos.side][moveExtra(m)];
    san = fileOf(g, cs.kingTo) > fileOf(g, cs.kingFrom) ? 'O-O' : 'O-O-O';
  } else {
    const code = Math.abs(pos.board[from]);
    const piece = cv.pieces[code];
    const capture = pos.capturedBy(m) !== 0;
    if (piece.pawn) {
      san = capture ? squareName(g, from)[0] + 'x' : '';
    } else {
      san = piece.def.letter;
      const rivals = legal.filter(
        (o) => o !== m && moveTo(o) === to && moveFrom(o) !== from && Math.abs(pos.board[moveFrom(o)]) === code,
      );
      if (rivals.length) {
        const sameFile = rivals.some((o) => fileOf(g, moveFrom(o)) === fileOf(g, from));
        const sameRank = rivals.some((o) => rankOf(g, moveFrom(o)) === rankOf(g, from));
        const name = squareName(g, from);
        if (!sameFile) san += name[0];
        else if (!sameRank) san += name.slice(1);
        else san += name;
      }
      if (capture) san += 'x';
    }
    san += squareName(g, to);
    if (flags & FLAG_PROMO) san += '=' + cv.pieces[moveExtra(m)].def.letter;
  }
  pos.make(m);
  if (pos.inCheck()) san += pos.hasLegalMove() ? '+' : '#';
  pos.unmake();
  return san;
}

