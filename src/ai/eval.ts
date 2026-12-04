import { BLACK, WHITE, fileOf, rankOf, type CompiledVariant, type Position } from '../engine';

/**
 * Variant-agnostic evaluation. Piece-square tables are generated from each piece's movement data
 * (empty-board mobility per square), so any new piece automatically gets sensible positional play.
 */
export interface EvalTables {
  /** [color][code] → per-square bonus, middlegame / endgame. */
  readonly mg: Int16Array[][];
  readonly eg: Int16Array[][];
  readonly value: Int16Array;
  readonly phase: Int8Array;
  readonly maxPhase: number;
  readonly pawnCodes: readonly number[];
}

const PASSED_BONUS = [0, 10, 15, 25, 45, 75, 120, 0];

export function buildEvalTables(cv: CompiledVariant): EvalTables {
  const g = cv.geometry;
  const n = cv.pieces.length;
  const mg: Int16Array[][] = [[], []];
  const eg: Int16Array[][] = [[], []];
  const value = new Int16Array(n);
  const phase = new Int8Array(n);
  const pawnCodes: number[] = [];
  const cf = (g.files - 1) / 2;
  const cr = (g.ranks - 1) / 2;
  const centrality = (sq: number) => {
    const df = Math.abs(fileOf(g, sq) - cf);
    const dr = Math.abs(rankOf(g, sq) - cr);
    return cf + cr - (df + dr); // 0 in the corner .. max in the centre
  };

  for (let code = 1; code < n; code++) {
    const p = cv.pieces[code];
    value[code] = p.def.value;
    const whiteMg = new Int16Array(cv.nsq);
    const whiteEg = new Int16Array(cv.nsq);
    if (p.royal) {
      for (let sq = 0; sq < cv.nsq; sq++) {
        const r = rankOf(g, sq);
        const f = fileOf(g, sq);
        const edgeFile = Math.min(f, g.files - 1 - f);
        whiteMg[sq] = (r === 0 ? 20 : -15 * r) - (edgeFile >= 2 && edgeFile <= cf ? 15 : 0);
        whiteEg[sq] = centrality(sq) * 8 - 20;
      }
    } else if (p.pawn) {
      pawnCodes.push(code);
      for (let sq = 0; sq < cv.nsq; sq++) {
        const r = rankOf(g, sq);
        const f = fileOf(g, sq);
        const central = Math.abs(f - cf) < 1 ? 1 : 0;
        whiteMg[sq] = (r - 1) * 4 + central * (r >= 2 && r <= 4 ? 18 : 0) - (central && r === 1 ? 10 : 0);
        whiteEg[sq] = (r - 1) * 12;
      }
    } else {
      let total = 0;
      for (let sq = 0; sq < cv.nsq; sq++) total += p.mobility[sq];
      const avg = total / cv.nsq;
      // Short-range pieces care a lot about centralisation; long-range sliders less so.
      const k = avg < 10 ? 5 : avg < 16 ? 3 : 2;
      for (let sq = 0; sq < cv.nsq; sq++) {
        const bonus = Math.round((p.mobility[sq] - avg) * k);
        whiteMg[sq] = bonus;
        whiteEg[sq] = bonus;
      }
      phase[code] = Math.max(1, Math.round(p.def.value / 300));
    }
    const blackMg = new Int16Array(cv.nsq);
    const blackEg = new Int16Array(cv.nsq);
    for (let sq = 0; sq < cv.nsq; sq++) {
      const mirrored = (g.ranks - 1 - rankOf(g, sq)) * g.files + fileOf(g, sq);
      blackMg[sq] = whiteMg[mirrored];
      blackEg[sq] = whiteEg[mirrored];
    }
    mg[WHITE][code] = whiteMg;
    eg[WHITE][code] = whiteEg;
    mg[BLACK][code] = blackMg;
    eg[BLACK][code] = blackEg;
  }

  // Phase total of the starting army (both sides).
  let maxPhase = 0;
  const startRows = cv.def.startFen.split(' ')[0];
  for (const ch of startRows) {
    const code = cv.codeByLetter[ch.toUpperCase()];
    if (code) maxPhase += phase[code];
  }
  return { mg, eg, value, phase, maxPhase: Math.max(1, maxPhase), pawnCodes };
}

/** Static evaluation in centipawns from the side to move's perspective. */
export function evaluate(pos: Position, t: EvalTables): number {
  const g = pos.cv.geometry;
  const board = pos.board;
  const files = g.files;
  let mgScore = 0;
  let egScore = 0;
  let phase = 0;
  // Pawn file counts and most-advanced/least-advanced pawn ranks per file.
  const pawnFiles = [new Int8Array(files), new Int8Array(files)];
  const isPawn = new Uint8Array(pos.cv.pieces.length);
  for (const c of t.pawnCodes) isPawn[c] = 1;

  for (let sq = 0; sq < pos.cv.nsq; sq++) {
    const p = board[sq];
    if (p === 0) continue;
    const color = p > 0 ? 0 : 1;
    const code = p > 0 ? p : -p;
    const s = color === 0 ? 1 : -1;
    mgScore += s * (t.value[code] + t.mg[color][code][sq]);
    egScore += s * (t.value[code] + t.eg[color][code][sq]);
    phase += t.phase[code];
    if (isPawn[code]) pawnFiles[color][sq % files]++;
  }

  // Pawn structure.
  for (let sq = 0; sq < pos.cv.nsq; sq++) {
    const p = board[sq];
    if (p === 0) continue;
    const code = p > 0 ? p : -p;
    if (!isPawn[code]) continue;
    const color = p > 0 ? 0 : 1;
    const s = color === 0 ? 1 : -1;
    const f = sq % files;
    const r = (sq / files) | 0;
    const own = pawnFiles[color];
    if (own[f] > 1) {
      mgScore -= s * 8;
      egScore -= s * 15;
    }
    if ((f === 0 || own[f - 1] === 0) && (f === files - 1 || own[f + 1] === 0)) {
      mgScore -= s * 10;
      egScore -= s * 12;
    }
    // Passed pawn: no enemy pawns ahead on this or adjacent files.
    let passed = true;
    const dir = color === 0 ? 1 : -1;
    for (let rr = r + dir; passed && rr >= 0 && rr < g.ranks; rr += dir) {
      for (let ff = Math.max(0, f - 1); ff <= Math.min(files - 1, f + 1); ff++) {
        const q = board[rr * files + ff];
        if (q !== 0 && (q > 0 ? 1 : 0) !== color && isPawn[q > 0 ? q : -q]) {
          passed = false;
          break;
        }
      }
    }
    if (passed) {
      const rel = color === 0 ? r : g.ranks - 1 - r;
      const b = PASSED_BONUS[Math.min(rel, PASSED_BONUS.length - 1)];
      mgScore += s * (b >> 1);
      egScore += s * b;
    }
  }

  // King pawn shield (middlegame).
  for (const color of [0, 1] as const) {
    const k = pos.kingSq[color];
    const kf = k % files;
    const kr = (k / files) | 0;
    const dir = color === 0 ? 1 : -1;
    let shield = 0;
    for (let ff = Math.max(0, kf - 1); ff <= Math.min(files - 1, kf + 1); ff++) {
      for (let d = 1; d <= 2; d++) {
        const rr = kr + dir * d;
        if (rr < 0 || rr >= g.ranks) continue;
        const q = board[rr * files + ff];
        if (q !== 0 && (q > 0 ? 0 : 1) === color && isPawn[q > 0 ? q : -q]) shield += d === 1 ? 12 : 6;
      }
    }
    mgScore += (color === 0 ? 1 : -1) * shield;
  }

  const ph = Math.min(phase, t.maxPhase);
  const score = Math.round((mgScore * ph + egScore * (t.maxPhase - ph)) / t.maxPhase);
  return (pos.side === WHITE ? score : -score) + 10;
}
