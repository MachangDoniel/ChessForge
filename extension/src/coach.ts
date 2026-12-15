import {
  WHITE,
  fileOf,
  moveFrom,
  moveTo,
  moveToSan,
  moveToUci,
  Position,
  rankOf,
  squareName,
} from '../../src/engine';
import { getCompiledVariant } from '../../src/variants';
import { isMateScore, MATE, Searcher } from '../../src/ai/search';
import type { HangingPiece, MoveCandidate, StrategyAnalysis, ThreatInfo } from './types';

const cv = getCompiledVariant('classic');
let cachedSearcher: Searcher | null = null;

function getSearcher(pos: Position): Searcher {
  if (!cachedSearcher) cachedSearcher = new Searcher(pos);
  return cachedSearcher;
}

function gradeFromLoss(cpLoss: number, isBest: boolean): MoveCandidate['grade'] {
  if (isBest || cpLoss <= 10) return 'best';
  if (cpLoss <= 45) return 'good';
  if (cpLoss <= 120) return 'inaccuracy';
  if (cpLoss <= 280) return 'mistake';
  return 'blunder';
}

function formatEval(whiteCp: number): string {
  if (isMateScore(whiteCp)) {
    const plies = Math.max(1, MATE - Math.abs(whiteCp));
    const moves = Math.ceil(plies / 2);
    return whiteCp > 0 ? `M${moves}` : `-M${moves}`;
  }
  const pawns = whiteCp / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(2)}`;
}

function findHangingPieces(pos: Position, owner: 0 | 1): HangingPiece[] {
  const g = pos.cv.geometry;
  const attacker = (owner ^ 1) as 0 | 1;
  const sign = owner === WHITE ? 1 : -1;
  const out: HangingPiece[] = [];

  for (let sq = 0; sq < pos.cv.nsq; sq++) {
    const p = pos.board[sq];
    if (p * sign <= 0) continue;
    const code = Math.abs(p);
    if (code === pos.cv.royalCode) continue;
    if (pos.isAttacked(sq, attacker) && !pos.isAttacked(sq, owner)) {
      const piece = pos.cv.pieces[code];
      out.push({
        square: squareName(g, sq),
        pieceName: piece.def.name,
        valueCp: piece.def.value,
      });
    }
  }

  return out.sort((a, b) => b.valueCp - a.valueCp);
}

function detectThreat(pos: Position, searcher: Searcher): ThreatInfo | null {
  if (pos.inCheck()) {
    return {
      uci: '',
      san: 'Check!',
      from: '',
      to: squareName(pos.cv.geometry, pos.kingSq[pos.side]),
      summary: 'Your king is in check — you must respond to the check immediately.',
    };
  }

  const parts = pos.toFen().split(/\s+/);
  parts[1] = pos.side === WHITE ? 'b' : 'w';
  parts[3] = '-';
  const flippedFen = parts.join(' ');

  try {
    const oppPos = Position.fromFen(cv, flippedFen);
    const legal = oppPos.legalMoves();
    if (!legal.length) return null;

    const oppResult = searcher.search(oppPos, { maxDepth: 3, timeMs: 120 });
    const m = oppResult.move;
    const g = oppPos.cv.geometry;
    const from = squareName(g, moveFrom(m));
    const to = squareName(g, moveTo(m));
    const san = moveToSan(oppPos, m, legal);
    const captured = oppPos.capturedBy(m);

    let summary = `If you pass, opponent threatens ${san} (${from} → ${to}).`;
    if (captured !== 0) {
      const victim = oppPos.cv.pieces[Math.abs(captured)].def.name.toLowerCase();
      summary = `Watch out: opponent threatens ${san} to capture your ${victim} on ${to}.`;
    } else if (san.includes('+') || san.includes('#')) {
      summary = `Watch out: opponent threatens ${san}, putting your king in check.`;
    }

    return { uci: moveToUci(oppPos, m), san, from, to, summary };
  } catch {
    return null;
  }
}

function buildStrategyTips(
  pos: Position,
  hangingOurs: HangingPiece[],
  hangingTheirs: HangingPiece[],
  threat: ThreatInfo | null,
): string[] {
  const tips: string[] = [];
  const g = pos.cv.geometry;
  const us = pos.side;
  const sign = us === WHITE ? 1 : -1;

  if (pos.inCheck()) {
    tips.push('King safety first: resolve the check (capture, block, or move your king).');
  }

  if (hangingOurs.length > 0) {
    const top = hangingOurs[0];
    tips.push(`Defend your ${top.pieceName} on ${top.square} — it is attacked and undefended.`);
  }

  if (hangingTheirs.length > 0) {
    const top = hangingTheirs[0];
    tips.push(`Target opponent's undefended ${top.pieceName} on ${top.square}.`);
  }

  if (threat && !pos.inCheck() && tips.length < 3) {
    tips.push(threat.summary);
  }

  if (pos.fullmove <= 12) {
    const backRank = us === WHITE ? 0 : g.ranks - 1;
    let undevelopedMinors = 0;
    for (let f = 0; f < g.files; f++) {
      const sq = f + backRank * g.files;
      const p = pos.board[sq];
      if (p * sign <= 0) continue;
      const letter = pos.cv.pieces[Math.abs(p)].def.letter;
      if (letter === 'N' || letter === 'B') undevelopedMinors++;
    }
    if (undevelopedMinors >= 2 && tips.length < 4) {
      tips.push(`Opening principle: ${undevelopedMinors} minor pieces are still on the back rank — develop knights and bishops.`);
    }

    const kingSq = pos.kingSq[us];
    const kingFile = fileOf(g, kingSq);
    const kingRank = rankOf(g, kingSq);
    if (kingRank === backRank && kingFile === 4 && tips.length < 4) {
      tips.push('King safety: consider castling soon to get your king out of the center.');
    }
  }

  const centerSquares = ['d4', 'e4', 'd5', 'e5'];
  let ourCenter = 0;
  for (let sq = 0; sq < pos.cv.nsq; sq++) {
    const p = pos.board[sq];
    if (p * sign > 0 && centerSquares.includes(squareName(g, sq))) {
      ourCenter++;
    }
  }
  if (ourCenter === 0 && pos.fullmove <= 15 && tips.length < 4) {
    tips.push('Center control: try to contest d4, e4, d5, or e5 with pawns or pieces.');
  }

  if (tips.length === 0) {
    tips.push('Position is balanced — look for active piece placement and coordinate attacks.');
  }

  return tips.slice(0, 4);
}

/**
 * Analyze a standard chess FEN using ChessForge's alpha-beta engine and return
 * best moves, bad/blunder moves, opponent threats, hanging pieces, and strategy tips.
 */
export function analyzePosition(fen: string, maxDepth = 4, timeMs = 350): StrategyAnalysis {
  const pos = Position.fromFen(cv, fen);
  const legal = pos.legalMoves();
  if (!legal.length) {
    throw new Error('No legal moves in this position (checkmate or stalemate).');
  }

  const searcher = getSearcher(pos);
  const result = searcher.search(pos, { maxDepth, timeMs, rootMargin: 10000 });
  const g = pos.cv.geometry;
  const bestScore = result.rootScores[0].score;

  const candidates: MoveCandidate[] = result.rootScores.map((r, idx) => {
    const cpLoss = Math.max(0, bestScore - r.score);
    return {
      uci: moveToUci(pos, r.move),
      san: moveToSan(pos, r.move, legal),
      from: squareName(g, moveFrom(r.move)),
      to: squareName(g, moveTo(r.move)),
      score: r.score,
      cpLoss,
      grade: gradeFromLoss(cpLoss, idx === 0),
    };
  });

  const bestMove = candidates[0];
  const goodMoves = candidates.filter((c) => c.grade === 'best' || c.grade === 'good').slice(0, 4);
  const badMoves = candidates
    .filter((c) => c.grade === 'mistake' || c.grade === 'blunder')
    .slice(-4)
    .reverse();

  const whiteCp = pos.side === WHITE ? bestScore : -bestScore;
  const hangingOurs = findHangingPieces(pos, pos.side);
  const hangingTheirs = findHangingPieces(pos, (pos.side ^ 1) as 0 | 1);
  const threat = detectThreat(pos, searcher);
  const tips = buildStrategyTips(pos, hangingOurs, hangingTheirs, threat);

  return {
    fen,
    sideToMove: pos.side === WHITE ? 'w' : 'b',
    evalLabel: formatEval(whiteCp),
    whiteCp,
    bestMove,
    goodMoves,
    badMoves,
    threat,
    hangingOurs,
    hangingTheirs,
    tips,
    depth: result.depth,
    nodes: result.nodes,
  };
}
