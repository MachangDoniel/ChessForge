import {
  FLAG_EP, FLAG_PROMO, NO_MOVE, moveExtra, moveFlags, moveFrom, moveTo, type Move, type Position,
} from '../engine';
import { buildEvalTables, evaluate, type EvalTables } from './eval';

export const MATE = 30000;
const INF = 32000;
const MAX_PLY = 96;
const TT_BITS = 19;
const TT_SIZE = 1 << TT_BITS;
const TT_EXACT = 1;
const TT_LOWER = 2;
const TT_UPPER = 3;

export interface SearchLimits {
  readonly maxDepth: number;
  readonly timeMs: number;
  /** Root candidates within this many centipawns of the best are scored exactly (for humanised play). */
  readonly rootMargin?: number;
}

export interface RootScore {
  readonly move: Move;
  /** Exact score if >= best - margin, otherwise an upper bound. */
  readonly score: number;
}

export interface SearchResult {
  readonly move: Move;
  readonly score: number;
  readonly depth: number;
  readonly nodes: number;
  readonly rootScores: readonly RootScore[];
}

class StopSearch extends Error {}

export const isMateScore = (s: number): boolean => Math.abs(s) > MATE - 1000;

/** Alpha-beta searcher bound to one variant's tables. Reusable across searches (keeps the TT warm). */
export class Searcher {
  private readonly tables: EvalTables;
  private readonly ttKeyLo = new Int32Array(TT_SIZE);
  private readonly ttKeyHi = new Int32Array(TT_SIZE);
  private readonly ttMove = new Int32Array(TT_SIZE);
  private readonly ttScore = new Int16Array(TT_SIZE);
  private readonly ttDepth = new Int8Array(TT_SIZE);
  private readonly ttFlag = new Int8Array(TT_SIZE);
  private readonly killers = new Int32Array(MAX_PLY * 2);
  private history: Int32Array;
  private nodes = 0;
  private deadline = 0;
  private pos!: Position;
  private readonly moveBuf: Move[][] = Array.from({ length: MAX_PLY + 1 }, () => []);
  private readonly scoreBuf: number[][] = Array.from({ length: MAX_PLY + 1 }, () => []);

  constructor(pos: Position) {
    this.tables = buildEvalTables(pos.cv);
    this.history = new Int32Array(pos.cv.nsq * pos.cv.nsq);
  }

  evaluateStatic(pos: Position): number {
    return evaluate(pos, this.tables);
  }

  search(pos: Position, limits: SearchLimits): SearchResult {
    this.pos = pos;
    this.nodes = 0;
    this.killers.fill(0);
    this.history = this.history.map((h) => h >> 2);
    this.deadline = Date.now() + limits.timeMs;
    const margin = limits.rootMargin ?? 0;

    const rootMoves = pos.legalMoves();
    if (!rootMoves.length) throw new Error('No legal moves');
    let best: SearchResult = {
      move: rootMoves[0], score: 0, depth: 0, nodes: 0, rootScores: rootMoves.map((m) => ({ move: m, score: -INF })),
    };
    if (rootMoves.length === 1) return { ...best, rootScores: [{ move: rootMoves[0], score: 0 }] };

    let order = rootMoves.slice();
    for (let depth = 1; depth <= limits.maxDepth; depth++) {
      try {
        const scores = this.searchRoot(order, depth, margin);
        const sorted = scores.slice().sort((a, b) => b.score - a.score);
        order = sorted.map((s) => s.move);
        best = { move: sorted[0].move, score: sorted[0].score, depth, nodes: this.nodes, rootScores: sorted };
        if (isMateScore(best.score) && MATE - Math.abs(best.score) <= depth) break;
      } catch (e) {
        if (e instanceof StopSearch) break;
        throw e;
      }
      if (Date.now() >= this.deadline) break;
    }
    return { ...best, nodes: this.nodes };
  }

  private searchRoot(moves: Move[], depth: number, margin: number): RootScore[] {
    const pos = this.pos;
    const out: RootScore[] = [];
    let bestScore = -INF;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      pos.make(m);
      let score: number;
      const floor = bestScore === -INF ? -INF : bestScore - margin - 1;
      if (i === 0) {
        score = -this.negamax(depth - 1, -INF, INF, 1, true);
      } else {
        score = -this.negamax(depth - 1, -(floor + 1), -floor, 1, true);
        if (score > floor) score = -this.negamax(depth - 1, -INF, -floor, 1, true);
      }
      pos.unmake();
      out.push({ move: m, score });
      if (score > bestScore) bestScore = score;
    }
    return out;
  }

  private checkTime(): void {
    if ((++this.nodes & 2047) === 0 && Date.now() >= this.deadline) throw new StopSearch();
  }

  private ttIndex(): number {
    return this.pos.hashLo & (TT_SIZE - 1);
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number, allowNull: boolean): number {
    const pos = this.pos;
    this.checkTime();
    if (pos.halfmove >= 100 || pos.repetitions() > 0) return 0;
    if (ply >= MAX_PLY) return evaluate(pos, this.tables);

    const us = pos.side;
    const inCheck = pos.inCheck();
    if (inCheck) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);

    // Mate distance pruning.
    alpha = Math.max(alpha, -MATE + ply);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    const idx = this.ttIndex();
    let ttMove = NO_MOVE;
    if (this.ttKeyLo[idx] === pos.hashLo && this.ttKeyHi[idx] === pos.hashHi) {
      ttMove = this.ttMove[idx];
      if (this.ttDepth[idx] >= depth) {
        const s = fromTT(this.ttScore[idx], ply);
        const f = this.ttFlag[idx];
        if (f === TT_EXACT || (f === TT_LOWER && s >= beta) || (f === TT_UPPER && s <= alpha)) return s;
      }
    }

    const pvNode = beta - alpha > 1;
    if (!pvNode && !inCheck) {
      const staticEval = evaluate(pos, this.tables);
      // Reverse futility pruning.
      if (depth <= 3 && staticEval - 120 * depth >= beta) return staticEval;
      // Null-move pruning (skipped without non-pawn material to avoid zugzwang blunders).
      if (allowNull && depth >= 3 && staticEval >= beta && this.hasPieces(us)) {
        pos.makeNull();
        const s = -this.negamax(depth - 3, -beta, -beta + 1, ply + 1, false);
        pos.unmakeNull();
        if (s >= beta) return beta;
      }
    }

    const moves = this.moveBuf[ply];
    moves.length = 0;
    pos.generatePseudo(moves);
    const scores = this.scoreBuf[ply];
    this.scoreMoves(moves, scores, ttMove, ply);

    let legal = 0;
    let bestScore = -INF;
    let bestMove = NO_MOVE;
    const alpha0 = alpha;
    for (let i = 0; i < moves.length; i++) {
      pickNext(moves, scores, i);
      const m = moves[i];
      const quiet = !this.isTactical(m);
      pos.make(m);
      if (pos.isAttacked(pos.kingSq[us], pos.side)) {
        pos.unmake();
        continue;
      }
      legal++;
      let score: number;
      if (legal === 1) {
        score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      } else {
        let r = 0;
        if (depth >= 3 && legal > 3 && quiet && !inCheck && !pos.inCheck()) r = legal > 8 ? 2 : 1;
        score = -this.negamax(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && (r > 0 || score < beta)) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      }
      pos.unmake();
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
        if (score > alpha) {
          alpha = score;
          if (alpha >= beta) {
            if (quiet) {
              if (this.killers[ply * 2] !== m) {
                this.killers[ply * 2 + 1] = this.killers[ply * 2];
                this.killers[ply * 2] = m;
              }
              this.history[moveFrom(m) * pos.cv.nsq + moveTo(m)] += depth * depth;
            }
            break;
          }
        }
      }
    }
    if (legal === 0) return inCheck ? -MATE + ply : 0;

    const flag = bestScore >= beta ? TT_LOWER : bestScore > alpha0 ? TT_EXACT : TT_UPPER;
    this.ttKeyLo[idx] = pos.hashLo;
    this.ttKeyHi[idx] = pos.hashHi;
    this.ttMove[idx] = bestMove;
    this.ttScore[idx] = toTT(bestScore, ply);
    this.ttDepth[idx] = depth;
    this.ttFlag[idx] = flag;
    return bestScore;
  }

  private quiesce(alpha: number, beta: number, ply: number): number {
    const pos = this.pos;
    this.checkTime();
    const standPat = evaluate(pos, this.tables);
    if (ply >= MAX_PLY) return standPat;
    if (standPat >= beta) return standPat;
    if (standPat > alpha) alpha = standPat;
    const us = pos.side;
    const moves = this.moveBuf[ply];
    moves.length = 0;
    pos.generatePseudo(moves, true);
    const scores = this.scoreBuf[ply];
    this.scoreMoves(moves, scores, NO_MOVE, ply);
    let best = standPat;
    for (let i = 0; i < moves.length; i++) {
      pickNext(moves, scores, i);
      const m = moves[i];
      // Delta pruning: skip captures that cannot raise alpha even with a margin.
      const gain = this.tables.value[Math.abs(pos.capturedBy(m))] + (moveFlags(m) & FLAG_PROMO ? this.tables.value[moveExtra(m)] : 0);
      if (standPat + gain + 200 < alpha) continue;
      pos.make(m);
      if (pos.isAttacked(pos.kingSq[us], pos.side)) {
        pos.unmake();
        continue;
      }
      const score = -this.quiesce(-beta, -alpha, ply + 1);
      pos.unmake();
      if (score > best) {
        best = score;
        if (score > alpha) {
          alpha = score;
          if (alpha >= beta) break;
        }
      }
    }
    return best;
  }

  private isTactical(m: Move): boolean {
    return this.pos.capturedBy(m) !== 0 || (moveFlags(m) & (FLAG_PROMO | FLAG_EP)) !== 0;
  }

  private hasPieces(color: number): boolean {
    const pos = this.pos;
    const sign = color === 0 ? 1 : -1;
    for (let sq = 0; sq < pos.cv.nsq; sq++) {
      const code = pos.board[sq] * sign;
      if (code > 0 && !pos.cv.pieces[code].royal && !pos.cv.pieces[code].pawn) return true;
    }
    return false;
  }

  private scoreMoves(moves: Move[], scores: number[], ttMove: Move, ply: number): void {
    const pos = this.pos;
    const value = this.tables.value;
    scores.length = moves.length;
    const k1 = this.killers[ply * 2];
    const k2 = this.killers[ply * 2 + 1];
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (m === ttMove) {
        scores[i] = 10_000_000;
        continue;
      }
      const victim = Math.abs(pos.capturedBy(m));
      if (victim) {
        const attacker = Math.abs(pos.board[moveFrom(m)]);
        scores[i] = 1_000_000 + value[victim] * 10 - (value[attacker] >> 4);
      } else if (moveFlags(m) & FLAG_PROMO) {
        scores[i] = 900_000 + value[moveExtra(m)];
      } else if (m === k1) {
        scores[i] = 800_000;
      } else if (m === k2) {
        scores[i] = 790_000;
      } else {
        scores[i] = Math.min(this.history[moveFrom(m) * pos.cv.nsq + moveTo(m)], 700_000);
      }
    }
  }
}

function pickNext(moves: Move[], scores: number[], start: number): void {
  let best = start;
  for (let j = start + 1; j < moves.length; j++) if (scores[j] > scores[best]) best = j;
  if (best !== start) {
    const tm = moves[start];
    moves[start] = moves[best];
    moves[best] = tm;
    const ts = scores[start];
    scores[start] = scores[best];
    scores[best] = ts;
  }
}

function toTT(score: number, ply: number): number {
  if (score > MATE - 1000) return score + ply;
  if (score < -MATE + 1000) return score - ply;
  return score;
}

function fromTT(score: number, ply: number): number {
  if (score > MATE - 1000) return score - ply;
  if (score < -MATE + 1000) return score + ply;
  return score;
}
