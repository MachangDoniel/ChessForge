export interface AiLevel {
  readonly level: number;
  readonly name: string;
  readonly blurb: string;
  readonly rating: number;
  readonly maxDepth: number;
  readonly timeMs: number;
  /** Moves within this many centipawns of the best are candidates (chosen with softmax weighting). */
  readonly margin: number;
  /** Softmax temperature in centipawns: higher = more random among candidates. */
  readonly temperature: number;
  /** Probability of playing a random legal move (that doesn't hang mate-in-one). */
  readonly blunder: number;
  readonly avatar: string;
}

export const AI_LEVELS: readonly AiLevel[] = Object.freeze([
  { level: 1, name: 'Pip', blurb: 'Just learned how the pieces move.', rating: 400, maxDepth: 1, timeMs: 300, margin: 300, temperature: 120, blunder: 0.3, avatar: '🐣' },
  { level: 2, name: 'Bramble', blurb: 'Plays for fun. Misses plenty.', rating: 800, maxDepth: 2, timeMs: 400, margin: 150, temperature: 60, blunder: 0.12, avatar: '🦊' },
  { level: 3, name: 'Juniper', blurb: 'Knows tactics, not always the best ones.', rating: 1100, maxDepth: 3, timeMs: 600, margin: 70, temperature: 30, blunder: 0.04, avatar: '🦉' },
  { level: 4, name: 'Corvin', blurb: 'Solid club player. Punishes loose pieces.', rating: 1400, maxDepth: 5, timeMs: 900, margin: 25, temperature: 12, blunder: 0, avatar: '🐺' },
  { level: 5, name: 'Valka', blurb: 'Sharp, calculating, rarely slips.', rating: 1650, maxDepth: 8, timeMs: 1600, margin: 8, temperature: 4, blunder: 0, avatar: '🦅' },
  { level: 6, name: 'The Forgemaster', blurb: 'Full-strength search. Bring your best.', rating: 1900, maxDepth: 64, timeMs: 3000, margin: 0, temperature: 1, blunder: 0, avatar: '🐉' },
]);

export const getAiLevel = (level: number): AiLevel => AI_LEVELS[Math.min(Math.max(level, 1), AI_LEVELS.length) - 1];

/** Time budget for this move: the level's budget, capped by the AI's own clock. */
export function timeBudget(level: AiLevel, clock?: { remainingMs: number; incrementMs: number }): number {
  if (!clock) return level.timeMs;
  const fromClock = clock.remainingMs / 30 + clock.incrementMs * 0.75;
  return Math.max(50, Math.min(level.timeMs, fromClock));
}
