/**
 * Pure progression rules: XP, levels, ranks, mastery stars, achievements, streaks.
 * Presentation-only: nothing here affects rules or AI.
 */
import type { ResultReason } from '../engine/rules';

export const PROGRESS_VERSION = 1;

export interface VariantStats {
  wins: number;
  draws: number;
  losses: number;
}

export interface ProgressState {
  version: number;
  xp: number;
  gamesPlayed: number;
  checkmateWins: number;
  stats: Record<string, VariantStats>;
  /** Highest AI level beaten per variant. */
  bestWinLevel: Record<string, number>;
  achievements: Record<string, number>;
  streak: { current: number; best: number };
}

export const emptyProgress = (): ProgressState => ({
  version: PROGRESS_VERSION,
  xp: 0,
  gamesPlayed: 0,
  checkmateWins: 0,
  stats: {},
  bestWinLevel: {},
  achievements: {},
  streak: { current: 0, best: 0 },
});

export type Outcome = 'win' | 'draw' | 'loss';

export interface GameSummary {
  readonly variantId: string;
  readonly opponent: 'ai' | 'local';
  readonly aiLevel: number;
  /** From the human's point of view (for local games: always 'draw' unless decisive, see `localWinner`). */
  readonly outcome: Outcome;
  readonly reason: ResultReason;
  readonly plies: number;
  readonly takebacks: number;
  readonly promotions: number;
  /** Worst material balance (centipawns) the human faced during the game. */
  readonly worstMaterial: number;
  /** Initial clock time in ms, or null for untimed games. */
  readonly clockMs: number | null;
}

// ------------------------------------------------------------------ levels & ranks

/** Total XP needed to reach `level` (level 1 = 0 XP). */
export const xpForLevel = (level: number): number => 50 * level * (level - 1);

export function levelForXp(xp: number): number {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  return level;
}

export const RANKS: readonly { minLevel: number; title: string; icon: string }[] = [
  { minLevel: 1, title: 'Pawn', icon: '♟' },
  { minLevel: 3, title: 'Squire', icon: '🛡️' },
  { minLevel: 6, title: 'Knight', icon: '🐴' },
  { minLevel: 10, title: 'Bishop', icon: '⛪' },
  { minLevel: 15, title: 'Rook', icon: '🏰' },
  { minLevel: 20, title: 'Archon', icon: '🔮' },
  { minLevel: 30, title: 'Sovereign', icon: '👑' },
];

export function rankForLevel(level: number) {
  let r = RANKS[0];
  for (const x of RANKS) if (level >= x.minLevel) r = x;
  return r;
}

export function levelProgress(xp: number) {
  const level = levelForXp(xp);
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, into: xp - base, needed: next - base, fraction: (xp - base) / (next - base), rank: rankForLevel(level) };
}

// ------------------------------------------------------------------ mastery

/** AI levels that award mastery stars 1, 2 and 3. */
export const MASTERY_THRESHOLDS = [2, 4, 6] as const;

export const masteryStars = (bestWinLevel: number | undefined): number =>
  MASTERY_THRESHOLDS.filter((t) => (bestWinLevel ?? 0) >= t).length;

// ------------------------------------------------------------------ achievements

export interface AchievementDef {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly tier: 'bronze' | 'silver' | 'gold';
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first-steps', title: 'First Steps', description: 'Finish your first game.', icon: '👣', tier: 'bronze' },
  { id: 'first-victory', title: 'First Victory', description: 'Beat the AI for the first time.', icon: '🏆', tier: 'bronze' },
  { id: 'amazon-tamer', title: 'Amazon Tamer', description: 'Win a game of Amazon Chess against the AI.', icon: '🗡️', tier: 'silver' },
  { id: 'arch-rival', title: 'Arch Rival', description: 'Win a game of Archbishop Chess against the AI.', icon: '🔱', tier: 'silver' },
  { id: 'chancellors-seal', title: "Chancellor's Seal", description: 'Win a game of Chancellor Chess against the AI.', icon: '🏯', tier: 'silver' },
  { id: 'hybrid-master', title: 'Hybrid Master', description: 'Beat the AI in all four modes.', icon: '🧬', tier: 'gold' },
  { id: 'promotion-party', title: 'Promotion Party', description: 'Promote two or more pawns in one game.', icon: '🎉', tier: 'silver' },
  { id: 'comeback-kid', title: 'Comeback Kid', description: 'Win after being down 5 or more points of material.', icon: '🔥', tier: 'gold' },
  { id: 'speed-demon', title: 'Speed Demon', description: 'Win a game with 3 minutes or less on the clock.', icon: '⚡', tier: 'silver' },
  { id: 'blitzkrieg', title: 'Blitzkrieg', description: 'Checkmate the AI in 20 moves or fewer.', icon: '💥', tier: 'silver' },
  { id: 'iron-will', title: 'Iron Will', description: 'Beat AI level 4+ without a single takeback.', icon: '🛡️', tier: 'silver' },
  { id: 'giant-slayer', title: 'Giant Slayer', description: 'Defeat The Forgemaster (AI level 6).', icon: '🐉', tier: 'gold' },
  { id: 'on-fire', title: 'On Fire', description: 'Win 3 games in a row.', icon: '🌶️', tier: 'silver' },
  { id: 'checkmate-artist', title: 'Checkmate Artist', description: 'Win 10 games by checkmate.', icon: '🎨', tier: 'gold' },
  { id: 'marathon', title: 'Marathon', description: 'Finish a game lasting 80 moves or more.', icon: '🏃', tier: 'bronze' },
];

export const VARIANT_ACHIEVEMENT: Record<string, string> = {
  amazon: 'amazon-tamer',
  archbishop: 'arch-rival',
  chancellor: 'chancellors-seal',
};

// ------------------------------------------------------------------ applying a result

export interface XpLine {
  readonly label: string;
  readonly xp: number;
}

export interface Reward {
  readonly before: ProgressState;
  readonly after: ProgressState;
  readonly xpLines: readonly XpLine[];
  readonly xpGained: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly newAchievements: readonly AchievementDef[];
  readonly starsBefore: number;
  readonly starsAfter: number;
}

const clone = (s: ProgressState): ProgressState => JSON.parse(JSON.stringify(s));

export function applyGameResult(before: ProgressState, g: GameSummary, now = Date.now()): Reward {
  const s = clone(before);
  const vs = (s.stats[g.variantId] ??= { wins: 0, draws: 0, losses: 0 });
  const lines: XpLine[] = [];
  const vsAi = g.opponent === 'ai';
  const won = vsAi && g.outcome === 'win';
  const starsBefore = masteryStars(s.bestWinLevel[g.variantId]);

  s.gamesPlayed++;
  if (vsAi) {
    if (g.outcome === 'win') vs.wins++;
    else if (g.outcome === 'draw') vs.draws++;
    else vs.losses++;
  }

  if (!vsAi) {
    lines.push({ label: 'Pass & play game', xp: 15 });
  } else if (g.outcome === 'win') {
    lines.push({ label: `Victory vs level ${g.aiLevel}`, xp: 50 + g.aiLevel * 25 });
    if (g.reason === 'checkmate') lines.push({ label: 'Checkmate finish', xp: 15 });
    if (vs.wins === 1) lines.push({ label: 'First win in this mode', xp: 100 });
  } else if (g.outcome === 'draw') {
    lines.push({ label: `Draw vs level ${g.aiLevel}`, xp: 20 + g.aiLevel * 8 });
  } else {
    lines.push({ label: 'Battle experience', xp: 10 + g.aiLevel * 3 });
  }

  if (vsAi) {
    if (won) {
      s.streak.current++;
      s.streak.best = Math.max(s.streak.best, s.streak.current);
      if (s.streak.current >= 2) lines.push({ label: `Win streak ×${s.streak.current}`, xp: Math.min(50, 10 * s.streak.current) });
      if (g.reason === 'checkmate') s.checkmateWins++;
      s.bestWinLevel[g.variantId] = Math.max(s.bestWinLevel[g.variantId] ?? 0, g.aiLevel);
    } else if (g.outcome === 'loss') {
      s.streak.current = 0;
    }
  }
  const starsAfter = masteryStars(s.bestWinLevel[g.variantId]);
  if (starsAfter > starsBefore) lines.push({ label: `Mastery star${starsAfter - starsBefore > 1 ? 's' : ''} earned`, xp: 75 * (starsAfter - starsBefore) });

  let xpGained = lines.reduce((a, l) => a + l.xp, 0);
  if (vsAi && g.takebacks > 0) {
    const penalty = -Math.round(xpGained / 2);
    lines.push({ label: `Takebacks used (×½)`, xp: penalty });
    xpGained += penalty;
  }

  // Achievements.
  const unlocked: AchievementDef[] = [];
  const unlock = (id: string) => {
    if (s.achievements[id]) return;
    s.achievements[id] = now;
    unlocked.push(ACHIEVEMENTS.find((a) => a.id === id)!);
  };
  unlock('first-steps');
  if (g.plies >= 160) unlock('marathon');
  if (won) {
    unlock('first-victory');
    if (VARIANT_ACHIEVEMENT[g.variantId]) unlock(VARIANT_ACHIEVEMENT[g.variantId]);
    if (['classic', 'amazon', 'archbishop', 'chancellor'].every((v) => (s.stats[v]?.wins ?? 0) > 0)) unlock('hybrid-master');
    if (g.promotions >= 2) unlock('promotion-party');
    if (g.worstMaterial <= -500) unlock('comeback-kid');
    if (g.clockMs !== null && g.clockMs <= 180_000) unlock('speed-demon');
    if (g.reason === 'checkmate' && g.plies <= 40) unlock('blitzkrieg');
    if (g.aiLevel >= 4 && g.takebacks === 0) unlock('iron-will');
    if (g.aiLevel >= 6) unlock('giant-slayer');
    if (s.streak.current >= 3) unlock('on-fire');
    if (s.checkmateWins >= 10) unlock('checkmate-artist');
  }
  for (const a of unlocked) {
    const bonus = a.tier === 'gold' ? 100 : a.tier === 'silver' ? 50 : 25;
    lines.push({ label: `Achievement: ${a.title}`, xp: bonus });
    xpGained += bonus;
  }

  s.xp = Math.max(0, s.xp + xpGained);
  return {
    before, after: s, xpLines: lines, xpGained,
    levelBefore: levelForXp(before.xp), levelAfter: levelForXp(s.xp),
    newAchievements: unlocked, starsBefore, starsAfter,
  };
}
