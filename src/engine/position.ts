import { BLACK, WHITE, zobristPieceIndex, type Color, type CompiledVariant } from './compile';
import { fileOf, parseSquare, rankOf, squareName, squareOf } from './geometry';
import {
  FLAG_CASTLE, FLAG_DOUBLE, FLAG_EP, FLAG_PROMO, encodeMove, moveExtra, moveFlags, moveFrom, moveTo, type Move,
} from './move';

const UNDO_SIZE = 9;

/**
 * Mutable, search-optimised position. Pieces are stored as signed piece codes: +code for White,
 * -code for Black, 0 for empty. All movement comes from the compiled variant tables.
 */
export class Position {
  readonly cv: CompiledVariant;
  readonly board: Int8Array;
  side: Color = WHITE;
  /** Bitmask of castling rights; bit (color*4 + sideIndex). */
  castling = 0;
  /** En-passant target square or -1. */
  ep = -1;
  /** Square of the pawn that can be captured en passant. */
  epVictim = -1;
  epInHash = false;
  halfmove = 0;
  fullmove = 1;
  readonly kingSq: [number, number] = [-1, -1];
  hashLo = 0;
  hashHi = 0;
  /** Flat undo stack, UNDO_SIZE entries per ply. */
  private undo: number[] = [];
  /** Hash of the position before each move made (for repetition detection). */
  private histLo: number[] = [];
  private histHi: number[] = [];
  /** Per-square stamps used to de-duplicate targets of overlapping (compound) pieces. */
  private readonly targetStamp: Int32Array;
  private stampId = 0;

  constructor(cv: CompiledVariant) {
    this.cv = cv;
    this.board = new Int8Array(cv.nsq);
    this.targetStamp = new Int32Array(cv.nsq);
  }

  static fromFen(cv: CompiledVariant, fen: string): Position {
    const pos = new Position(cv);
    pos.loadFen(fen);
    return pos;
  }

  get ply(): number {
    return this.histLo.length;
  }

  clone(): Position {
    const p = Position.fromFen(this.cv, this.toFen());
    p.histLo = this.histLo.slice();
    p.histHi = this.histHi.slice();
    return p;
  }

  // ---------------------------------------------------------------- FEN

  loadFen(fen: string): void {
    const g = this.cv.geometry;
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) throw new Error(`Invalid FEN: ${fen}`);
    const [placement, side, castling, ep, half, full] = parts;
    this.board.fill(0);
    this.kingSq[0] = this.kingSq[1] = -1;
    const rows = placement.split('/');
    if (rows.length !== g.ranks) throw new Error(`FEN must have ${g.ranks} ranks`);
    rows.forEach((row, i) => {
      const rank = g.ranks - 1 - i;
      let file = 0;
      const tokens = row.match(/\d+|[a-zA-Z]/g) ?? [];
      for (const tok of tokens) {
        if (/\d/.test(tok)) {
          file += Number(tok);
          continue;
        }
        const code = this.cv.codeByLetter[tok.toUpperCase()];
        if (!code) throw new Error(`Unknown piece letter "${tok}" for this variant`);
        if (file >= g.files) throw new Error(`FEN rank ${rank + 1} too long`);
        const color = tok === tok.toUpperCase() ? WHITE : BLACK;
        const sq = squareOf(g, file, rank);
        this.board[sq] = color === WHITE ? code : -code;
        if (code === this.cv.royalCode) {
          if (this.kingSq[color] !== -1) throw new Error('More than one royal piece per side');
          this.kingSq[color] = sq;
        }
        file++;
      }
      if (file !== g.files) throw new Error(`FEN rank ${rank + 1} has wrong length`);
    });
    if (this.kingSq[0] < 0 || this.kingSq[1] < 0) throw new Error('Each side needs exactly one royal piece');
    if (side !== 'w' && side !== 'b') throw new Error('Invalid side to move');
    this.side = side === 'w' ? WHITE : BLACK;
    this.castling = 0;
    if (castling !== '-') {
      for (const ch of castling) {
        for (const color of [WHITE, BLACK] as Color[]) {
          for (const cs of this.cv.castling[color]) if (cs.fen === ch) this.castling |= cs.right;
        }
      }
    }
    this.ep = -1;
    this.epVictim = -1;
    if (ep !== '-') {
      const sq = parseSquare(g, ep);
      if (sq !== null) {
        this.ep = sq;
        this.epVictim = this.side === WHITE ? sq - g.files : sq + g.files;
      }
    }
    this.halfmove = Number(half ?? 0) || 0;
    this.fullmove = Number(full ?? 1) || 1;
    this.epInHash = this.ep >= 0 && this.canCaptureEp(this.side);
    this.undo = [];
    this.histLo = [];
    this.histHi = [];
    this.computeHash();
  }

  toFen(): string {
    const g = this.cv.geometry;
    const rows: string[] = [];
    for (let rank = g.ranks - 1; rank >= 0; rank--) {
      let row = '';
      let empty = 0;
      for (let file = 0; file < g.files; file++) {
        const p = this.board[squareOf(g, file, rank)];
        if (p === 0) {
          empty++;
          continue;
        }
        if (empty) row += empty;
        empty = 0;
        const letter = this.cv.pieces[Math.abs(p)].def.letter;
        row += p > 0 ? letter : letter.toLowerCase();
      }
      if (empty) row += empty;
      rows.push(row);
    }
    let castle = '';
    for (const color of [WHITE, BLACK] as Color[]) {
      for (const cs of this.cv.castling[color]) if (this.castling & cs.right) castle += cs.fen;
    }
    const ep = this.ep >= 0 ? squareName(g, this.ep) : '-';
    return `${rows.join('/')} ${this.side === WHITE ? 'w' : 'b'} ${castle || '-'} ${ep} ${this.halfmove} ${this.fullmove}`;
  }

  // ---------------------------------------------------------------- hashing

  computeHash(): void {
    const z = this.cv.zobrist;
    let lo = 0;
    let hi = 0;
    for (let sq = 0; sq < this.cv.nsq; sq++) {
      const p = this.board[sq];
      if (p === 0) continue;
      const idx = zobristPieceIndex(this.cv.nsq, Math.abs(p), p > 0 ? 0 : 1, sq);
      lo ^= z.pieceLo[idx];
      hi ^= z.pieceHi[idx];
    }
    if (this.side === BLACK) {
      lo ^= z.sideLo;
      hi ^= z.sideHi;
    }
    lo ^= z.castleLo[this.castling];
    hi ^= z.castleHi[this.castling];
    if (this.epInHash) {
      const f = fileOf(this.cv.geometry, this.ep);
      lo ^= z.epLo[f];
      hi ^= z.epHi[f];
    }
    this.hashLo = lo;
    this.hashHi = hi;
  }

  private xorPiece(p: number, sq: number): void {
    const z = this.cv.zobrist;
    const idx = zobristPieceIndex(this.cv.nsq, p > 0 ? p : -p, p > 0 ? 0 : 1, sq);
    this.hashLo ^= z.pieceLo[idx];
    this.hashHi ^= z.pieceHi[idx];
  }

  private xorEp(): void {
    if (!this.epInHash) return;
    const f = fileOf(this.cv.geometry, this.ep);
    this.hashLo ^= this.cv.zobrist.epLo[f];
    this.hashHi ^= this.cv.zobrist.epHi[f];
  }

  /** True if `color` has an en-passant-capable pawn that attacks the current ep square. */
  private canCaptureEp(color: Color): boolean {
    if (!this.cv.def.rules.enPassant) return false;
    const sign = color === WHITE ? 1 : -1;
    for (const dir of this.cv.attackDirs[color]) {
      const ray = dir.rays[this.ep];
      if (!ray.length) continue;
      const p = this.board[ray[0]] * sign;
      if (p > 0 && this.cv.pieces[p].pawn?.enPassant && dir.limits[p] >= 1) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- attacks

  /** Is `sq` attacked by any piece of colour `by`? Generic over every piece type via reverse rays. */
  isAttacked(sq: number, by: Color): boolean {
    const board = this.board;
    const dirs = this.cv.attackDirs[by];
    const sign = by === WHITE ? 1 : -1;
    for (let d = 0; d < dirs.length; d++) {
      const dir = dirs[d];
      const ray = dir.rays[sq];
      for (let i = 0; i < ray.length; i++) {
        const p = board[ray[i]];
        if (p === 0) continue;
        const code = p * sign;
        if (code > 0 && dir.limits[code] > i) return true;
        break;
      }
    }
    return false;
  }

  inCheck(color: Color = this.side): boolean {
    return this.isAttacked(this.kingSq[color], (color ^ 1) as Color);
  }

  // ---------------------------------------------------------------- move generation

  /** Pseudo-legal moves (may leave own royal in check). `tacticalOnly` = captures and promotions. */
  generatePseudo(out: Move[], tacticalOnly = false): void {
    const cv = this.cv;
    const g = cv.geometry;
    const board = this.board;
    const us = this.side;
    const sign = us === WHITE ? 1 : -1;
    const lastRank = cv.lastRank[us];
    const epAllowed = cv.def.rules.enPassant && this.ep >= 0;

    for (let from = 0; from < cv.nsq; from++) {
      const code = board[from] * sign;
      if (code <= 0) continue;
      const piece = cv.pieces[code];
      const pawn = piece.pawn;
      const rays = piece.moveRays[us][from];
      // Overlapping components (e.g. rook slide + king step) reach some squares twice: emit once.
      const dedupe = piece.overlapping;
      const stamp = this.targetStamp;
      const id = dedupe ? ++this.stampId : 0;
      for (let r = 0; r < rays.length; r++) {
        const ray = rays[r];
        const sqs = ray.sqs;
        for (let i = 0; i < sqs.length; i++) {
          const to = sqs[i];
          const q = board[to];
          if (dedupe && stamp[to] === id) {
            if (q === 0) continue;
            break;
          }
          if (q === 0) {
            if (dedupe && (ray.move || (pawn && ray.capture && epAllowed && to === this.ep))) stamp[to] = id;
            if (pawn && ray.capture && !ray.move && epAllowed && to === this.ep && pawn.enPassant) {
              out.push(encodeMove(from, to, 0, FLAG_EP));
            } else if (ray.move) {
              if (pawn && rankOf(g, to) === lastRank) this.pushPromotions(out, from, to);
              else if (!tacticalOnly) out.push(encodeMove(from, to));
            }
            continue;
          }
          if (q * sign < 0 && ray.capture) {
            if (dedupe) stamp[to] = id;
            if (pawn && rankOf(g, to) === lastRank) this.pushPromotions(out, from, to);
            else out.push(encodeMove(from, to));
          }
          break;
        }
      }
      if (pawn && !tacticalOnly) {
        const relRank = us === WHITE ? rankOf(g, from) : g.ranks - 1 - rankOf(g, from);
        if (pawn.doubleStepRanks.includes(relRank)) {
          const f0 = fileOf(g, from);
          const r0 = rankOf(g, from);
          for (const v of piece.pushVectors[us]) {
            const f2 = f0 + 2 * v[0];
            const r2 = r0 + 2 * v[1];
            if (f2 < 0 || f2 >= g.files || r2 < 0 || r2 >= g.ranks) continue;
            const one = squareOf(g, f0 + v[0], r0 + v[1]);
            const two = squareOf(g, f2, r2);
            if (board[one] === 0 && board[two] === 0 && rankOf(g, two) !== lastRank) {
              out.push(encodeMove(from, two, 0, FLAG_DOUBLE));
            }
          }
        }
      }
    }

    if (!tacticalOnly && this.castling) this.generateCastling(out);
  }

  private pushPromotions(out: Move[], from: number, to: number): void {
    for (const code of this.cv.promotionCodes) out.push(encodeMove(from, to, code, FLAG_PROMO));
  }

  private generateCastling(out: Move[]): void {
    const us = this.side;
    const them = (us ^ 1) as Color;
    const sign = us === WHITE ? 1 : -1;
    for (const cs of this.cv.castling[us]) {
      if (!(this.castling & cs.right)) continue;
      if (this.board[cs.kingFrom] !== this.cv.royalCode * sign) continue;
      if (this.board[cs.rookFrom] !== this.cv.rookCode * sign) continue;
      if (cs.mustBeEmpty.some((sq) => this.board[sq] !== 0)) continue;
      if (cs.kingPath.some((sq) => this.isAttacked(sq, them))) continue;
      out.push(encodeMove(cs.kingFrom, cs.kingTo, cs.index, FLAG_CASTLE));
    }
  }

  /** Fully legal moves. */
  legalMoves(): Move[] {
    const pseudo: Move[] = [];
    this.generatePseudo(pseudo);
    const legal: Move[] = [];
    const us = this.side;
    for (const m of pseudo) {
      this.make(m);
      if (!this.isAttacked(this.kingSq[us], this.side)) legal.push(m);
      this.unmake();
    }
    return legal;
  }

  hasLegalMove(): boolean {
    const pseudo: Move[] = [];
    this.generatePseudo(pseudo);
    const us = this.side;
    for (const m of pseudo) {
      this.make(m);
      const ok = !this.isAttacked(this.kingSq[us], this.side);
      this.unmake();
      if (ok) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- make / unmake

  /** Captured piece (signed) of the given move in the current position, 0 if none. */
  capturedBy(m: Move): number {
    return moveFlags(m) & FLAG_EP ? this.board[this.epVictim] : moveFlags(m) & FLAG_CASTLE ? 0 : this.board[moveTo(m)];
  }

  make(m: Move): void {
    const cv = this.cv;
    const board = this.board;
    const from = moveFrom(m);
    const to = moveTo(m);
    const flags = moveFlags(m);
    const us = this.side;
    const sign = us === WHITE ? 1 : -1;
    const p = board[from];
    const code = p * sign;

    let captured = 0;
    let capSq = to;
    if (flags & FLAG_EP) {
      capSq = this.epVictim;
      captured = board[capSq];
    } else if (!(flags & FLAG_CASTLE)) {
      captured = board[to];
    }

    this.undo.push(m, captured, capSq, this.castling, this.ep, this.epVictim, this.epInHash ? 1 : 0, this.halfmove, p);
    this.histLo.push(this.hashLo);
    this.histHi.push(this.hashHi);

    this.xorEp();

    if (flags & FLAG_CASTLE) {
      const cs = cv.castling[us][moveExtra(m)];
      const rook = board[cs.rookFrom];
      board[cs.kingFrom] = 0;
      board[cs.rookFrom] = 0;
      this.xorPiece(p, cs.kingFrom);
      this.xorPiece(rook, cs.rookFrom);
      board[cs.kingTo] = p;
      board[cs.rookTo] = rook;
      this.xorPiece(p, cs.kingTo);
      this.xorPiece(rook, cs.rookTo);
      this.kingSq[us] = cs.kingTo;
    } else {
      if (captured) {
        board[capSq] = 0;
        this.xorPiece(captured, capSq);
      }
      board[from] = 0;
      this.xorPiece(p, from);
      const placed = flags & FLAG_PROMO ? moveExtra(m) * sign : p;
      board[to] = placed;
      this.xorPiece(placed, to);
      if (code === cv.royalCode) this.kingSq[us] = to;
    }

    const z = cv.zobrist;
    this.hashLo ^= z.castleLo[this.castling];
    this.hashHi ^= z.castleHi[this.castling];
    this.castling &= cv.castleMask[from] & cv.castleMask[to];
    this.hashLo ^= z.castleLo[this.castling];
    this.hashHi ^= z.castleHi[this.castling];

    if (flags & FLAG_DOUBLE) {
      this.ep = (from + to) >> 1;
      this.epVictim = to;
    } else {
      this.ep = -1;
      this.epVictim = -1;
    }

    this.halfmove = cv.pieces[code].pawn || captured ? 0 : this.halfmove + 1;
    if (us === BLACK) this.fullmove++;
    this.side = (us ^ 1) as Color;
    this.hashLo ^= z.sideLo;
    this.hashHi ^= z.sideHi;

    this.epInHash = this.ep >= 0 && this.canCaptureEp(this.side);
    this.xorEp();
  }

  unmake(): void {
    const u = this.undo;
    const base = u.length - UNDO_SIZE;
    const m = u[base];
    const captured = u[base + 1];
    const capSq = u[base + 2];
    this.castling = u[base + 3];
    this.ep = u[base + 4];
    this.epVictim = u[base + 5];
    this.epInHash = u[base + 6] === 1;
    this.halfmove = u[base + 7];
    const movedPiece = u[base + 8];
    u.length = base;
    this.hashLo = this.histLo.pop()!;
    this.hashHi = this.histHi.pop()!;

    this.side = (this.side ^ 1) as Color;
    const us = this.side;
    if (us === BLACK) this.fullmove--;
    const sign = us === WHITE ? 1 : -1;
    const board = this.board;
    const from = moveFrom(m);
    const to = moveTo(m);
    const flags = moveFlags(m);

    if (flags & FLAG_CASTLE) {
      const cs = this.cv.castling[us][moveExtra(m)];
      const king = board[cs.kingTo];
      const rook = board[cs.rookTo];
      board[cs.kingTo] = 0;
      board[cs.rookTo] = 0;
      board[cs.kingFrom] = king;
      board[cs.rookFrom] = rook;
      this.kingSq[us] = cs.kingFrom;
      return;
    }
    const moved = movedPiece;
    board[to] = 0;
    board[from] = moved;
    if (captured) board[capSq] = captured;
    if (moved * sign === this.cv.royalCode) this.kingSq[us] = from;
  }

  /** Pass the turn (used by null-move pruning in search). */
  makeNull(): void {
    this.undo.push(0, 0, 0, this.castling, this.ep, this.epVictim, this.epInHash ? 1 : 0, this.halfmove, 1);
    this.histLo.push(this.hashLo);
    this.histHi.push(this.hashHi);
    this.xorEp();
    this.ep = -1;
    this.epVictim = -1;
    this.epInHash = false;
    this.halfmove = 0;
    this.side = (this.side ^ 1) as Color;
    this.hashLo ^= this.cv.zobrist.sideLo;
    this.hashHi ^= this.cv.zobrist.sideHi;
  }

  unmakeNull(): void {
    const u = this.undo;
    const base = u.length - UNDO_SIZE;
    this.castling = u[base + 3];
    this.ep = u[base + 4];
    this.epVictim = u[base + 5];
    this.epInHash = u[base + 6] === 1;
    this.halfmove = u[base + 7];
    u.length = base;
    this.hashLo = this.histLo.pop()!;
    this.hashHi = this.histHi.pop()!;
    this.side = (this.side ^ 1) as Color;
  }

  // ---------------------------------------------------------------- repetition

  /** Number of earlier occurrences of the current position (same side to move), within the reversible window. */
  repetitions(): number {
    let count = 0;
    const n = this.histLo.length;
    const limit = Math.max(0, n - this.halfmove);
    for (let i = n - 2; i >= limit; i -= 2) {
      if (this.histLo[i] === this.hashLo && this.histHi[i] === this.hashHi) count++;
    }
    return count;
  }
}
