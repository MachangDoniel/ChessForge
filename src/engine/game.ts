import { WHITE, type Color, type CompiledVariant } from './compile';
import { FLAG_CASTLE, FLAG_EP, FLAG_PROMO, moveExtra, moveFlags, moveFrom, moveTo, type Move } from './move';
import { moveFromUci, moveToSan, moveToUci } from './notation';
import { Position } from './position';
import { boardResult, type GameResult } from './rules';

export interface MoveRecord {
  readonly move: Move;
  readonly uci: string;
  readonly san: string;
  readonly color: Color;
  readonly from: number;
  readonly to: number;
  /** Signed code of the moving piece. */
  readonly piece: number;
  /** Signed code of the captured piece, 0 if none. */
  readonly captured: number;
  readonly capturedSquare: number;
  /** Promotion piece code, 0 if none. */
  readonly promotion: number;
  readonly castle: { rookFrom: number; rookTo: number } | null;
  readonly check: boolean;
  readonly fenAfter: string;
  readonly boardAfter: Int8Array;
}

/**
 * UI-facing game facade. Owns a mutable Position synced to `cursor`, and an immutable list of move
 * records that supports undo / redo (playing a new move after undo discards the redo branch).
 */
export class Game {
  readonly cv: CompiledVariant;
  readonly startFen: string;
  readonly startBoard: Int8Array;
  private pos: Position;
  private records: MoveRecord[] = [];
  private cursorIndex = 0;
  private legalCache: Move[] | null = null;
  private statusCache: { cursor: number; result: GameResult | null } | null = null;

  constructor(cv: CompiledVariant, startFen = cv.def.startFen, uciMoves: readonly string[] = []) {
    this.cv = cv;
    this.startFen = startFen;
    this.pos = Position.fromFen(cv, startFen);
    this.startBoard = this.pos.board.slice();
    for (const u of uciMoves) {
      const m = moveFromUci(this.pos, u, this.legalMoves());
      if (m === null) throw new Error(`Illegal move in history: ${u}`);
      this.play(m);
    }
  }

  get cursor(): number {
    return this.cursorIndex;
  }
  get turn(): Color {
    return this.pos.side;
  }
  get board(): Int8Array {
    return this.pos.board;
  }
  get fen(): string {
    return this.pos.toFen();
  }
  get inCheck(): boolean {
    return this.pos.inCheck();
  }
  get kingSquare(): readonly [number, number] {
    return this.pos.kingSq;
  }
  /** Moves up to the cursor. */
  get history(): readonly MoveRecord[] {
    return this.records.slice(0, this.cursorIndex);
  }
  /** All recorded moves including the redo branch. */
  get allRecords(): readonly MoveRecord[] {
    return this.records;
  }
  get canUndo(): boolean {
    return this.cursorIndex > 0;
  }
  get canRedo(): boolean {
    return this.cursorIndex < this.records.length;
  }
  get lastMove(): MoveRecord | null {
    return this.cursorIndex ? this.records[this.cursorIndex - 1] : null;
  }
  get uciHistory(): string[] {
    return this.history.map((r) => r.uci);
  }

  /** A detached copy of the internal position (e.g. for the AI). */
  positionCopy(): Position {
    return this.pos.clone();
  }

  legalMoves(): Move[] {
    return (this.legalCache ??= this.pos.legalMoves());
  }

  movesFrom(sq: number): Move[] {
    return this.legalMoves().filter((m) => moveFrom(m) === sq);
  }

  /** Legal moves from→to; more than one means the user must pick a promotion piece. */
  movesBetween(from: number, to: number): Move[] {
    return this.legalMoves().filter((m) => moveFrom(m) === from && moveTo(m) === to);
  }

  findMove(from: number, to: number, promotion = 0): Move | null {
    const ms = this.movesBetween(from, to);
    if (!ms.length) return null;
    if (ms.length === 1) return ms[0];
    return ms.find((m) => moveFlags(m) & FLAG_PROMO && moveExtra(m) === promotion) ?? null;
  }

  /** Board-determined result at the cursor (checkmate, stalemate, draw rules). */
  status(): GameResult | null {
    if (this.statusCache?.cursor !== this.cursorIndex) {
      this.statusCache = { cursor: this.cursorIndex, result: boardResult(this.pos) };
    }
    return this.statusCache.result;
  }

  /** Plays a legal move. Throws on illegal input: the UI must only offer engine-provided moves. */
  play(m: Move): MoveRecord {
    const legal = this.legalMoves();
    if (!legal.includes(m)) throw new Error('Illegal move');
    const pos = this.pos;
    const flags = moveFlags(m);
    const from = moveFrom(m);
    const to = moveTo(m);
    let castle: MoveRecord['castle'] = null;
    if (flags & FLAG_CASTLE) {
      const cs = this.cv.castling[pos.side][moveExtra(m)];
      castle = { rookFrom: cs.rookFrom, rookTo: cs.rookTo };
    }
    const partial = {
      move: m,
      uci: moveToUci(pos, m),
      san: moveToSan(pos, m, legal),
      color: pos.side,
      from,
      to,
      piece: pos.board[from],
      captured: pos.capturedBy(m),
      capturedSquare: flags & FLAG_EP ? pos.epVictim : to,
      promotion: flags & FLAG_PROMO ? moveExtra(m) : 0,
      castle,
    };
    pos.make(m);
    const record: MoveRecord = { ...partial, check: pos.inCheck(), fenAfter: pos.toFen(), boardAfter: pos.board.slice() };
    this.records.length = this.cursorIndex;
    this.records.push(record);
    this.cursorIndex++;
    this.legalCache = null;
    return record;
  }

  undo(): MoveRecord | null {
    if (!this.canUndo) return null;
    this.pos.unmake();
    this.cursorIndex--;
    this.legalCache = null;
    return this.records[this.cursorIndex];
  }

  redo(): MoveRecord | null {
    if (!this.canRedo) return null;
    const rec = this.records[this.cursorIndex];
    this.pos.make(rec.move);
    this.cursorIndex++;
    this.legalCache = null;
    return rec;
  }

  /** Board after `ply` half-moves (0 = start). */
  boardAt(ply: number): Int8Array {
    return ply === 0 ? this.startBoard : this.records[ply - 1].boardAfter;
  }

  sideToMoveAt(ply: number): Color {
    const startSide: Color = this.startFen.split(' ')[1] === 'b' ? 1 : WHITE;
    return ((startSide + ply) % 2) as Color;
  }
}
