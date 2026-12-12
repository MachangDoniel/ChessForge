import { Game, moveToUci, type CompiledVariant, type Move, type VariantDefinition } from '../engine';
import { getAiLevel, timeBudget } from './difficulty';
import { MATE, Searcher, isMateScore, type RootScore } from './search';

export interface ThinkRequest {
  readonly variantId: string;
  readonly startFen: string;
  readonly moves: readonly string[];
  readonly level: number;
  readonly clock?: { remainingMs: number; incrementMs: number };
  /** Admin overrides for the level's search limits. */
  readonly maxDepth?: number;
  readonly timeMs?: number;
  /** Seed for reproducible tests; random when omitted. */
  readonly seed?: number;
  /** For player-made variants: the definition, since the worker has no copy of it. */
  readonly customVariant?: VariantDefinition;
}

export interface ThinkResult {
  readonly uci: string;
  /** Score in centipawns from the AI's perspective. */
  readonly score: number;
  readonly depth: number;
  readonly nodes: number;
}

const searchers = new Map<string, Searcher>();

function searcherFor(cv: CompiledVariant, game: Game): Searcher {
  let s = searchers.get(cv.def.id);
  if (!s) {
    s = new Searcher(game.positionCopy());
    searchers.set(cv.def.id, s);
  }
  return s;
}

/** Chooses a move with human-like imperfection according to the difficulty level. */
export function think(cv: CompiledVariant, req: ThinkRequest): ThinkResult {
  const game = new Game(cv, req.startFen, req.moves);
  const pos = game.positionCopy();
  const base = getAiLevel(req.level);
  const level = { ...base, maxDepth: req.maxDepth ?? base.maxDepth, timeMs: req.timeMs ?? base.timeMs };
  const rand = req.seed === undefined ? Math.random : seeded(req.seed);
  const searcher = searcherFor(cv, game);
  const res = searcher.search(pos, { maxDepth: level.maxDepth, timeMs: timeBudget(level, req.clock), rootMargin: level.margin });

  let chosen: Move = res.move;
  const best = res.rootScores[0]?.score ?? res.score;
  // Never throw away a forced mate, and always avoid being mated when an escape exists.
  if (!(isMateScore(best) && best > 0)) {
    const safe = res.rootScores.filter((r) => r.score > -MATE + 1000);
    if (safe.length && rand() < level.blunder) {
      chosen = safe[Math.floor(rand() * safe.length)].move;
    } else {
      chosen = softmaxPick(res.rootScores.filter((r) => r.score >= best - level.margin), level.temperature, rand) ?? res.move;
    }
  }
  const score = res.rootScores.find((r) => r.move === chosen)?.score ?? res.score;
  return { uci: moveToUci(pos, chosen), score, depth: res.depth, nodes: res.nodes };
}

/** Quick evaluation of the current position for the side to move (used to answer draw offers). */
export function assess(cv: CompiledVariant, req: Omit<ThinkRequest, 'level'>): number {
  const game = new Game(cv, req.startFen, req.moves);
  const res = searcherFor(cv, game).search(game.positionCopy(), { maxDepth: 6, timeMs: 400 });
  return res.score;
}

function softmaxPick(cands: RootScore[], temperature: number, rand: () => number): Move | null {
  if (!cands.length) return null;
  const max = Math.max(...cands.map((c) => c.score));
  const w = cands.map((c) => Math.exp((c.score - max) / Math.max(1, temperature)));
  const total = w.reduce((a, b) => a + b, 0);
  let x = rand() * total;
  for (let i = 0; i < cands.length; i++) {
    x -= w[i];
    if (x <= 0) return cands[i].move;
  }
  return cands[cands.length - 1].move;
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
