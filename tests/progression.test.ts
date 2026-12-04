import { describe, expect, it } from 'vitest';
import { applyGameResult, emptyProgress, levelForXp, masteryStars, xpForLevel, type GameSummary } from '../src/progression/progression';

const base: GameSummary = {
  variantId: 'amazon', opponent: 'ai', aiLevel: 4, outcome: 'win', reason: 'checkmate', plies: 30,
  takebacks: 0, promotions: 0, worstMaterial: 0, clockMs: 600_000,
};

describe('progression', () => {
  it('levels', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(xpForLevel(5))).toBe(5);
    expect(levelForXp(xpForLevel(5) - 1)).toBe(4);
  });

  it('a first win grants XP, stars and achievements', () => {
    const r = applyGameResult(emptyProgress(), base);
    expect(r.after.stats.amazon).toEqual({ wins: 1, draws: 0, losses: 0 });
    expect(r.starsAfter).toBe(2);
    expect(r.newAchievements.map((a) => a.id)).toEqual(
      expect.arrayContaining(['first-steps', 'first-victory', 'amazon-tamer', 'blitzkrieg', 'iron-will']),
    );
    expect(r.xpGained).toBe(r.xpLines.reduce((a, l) => a + l.xp, 0));
    expect(r.after.xp).toBe(r.xpGained);
  });

  it('achievements unlock once and takebacks halve XP', () => {
    const once = applyGameResult(emptyProgress(), base).after;
    const again = applyGameResult(once, { ...base, takebacks: 1 });
    expect(again.newAchievements).toHaveLength(0);
    expect(again.xpLines.some((l) => l.label.includes('Takebacks'))).toBe(true);
  });

  it('streaks build and break', () => {
    let s = emptyProgress();
    for (let i = 0; i < 3; i++) s = applyGameResult(s, base).after;
    expect(s.streak).toEqual({ current: 3, best: 3 });
    expect(s.achievements['on-fire']).toBeTruthy();
    s = applyGameResult(s, { ...base, outcome: 'loss', reason: 'checkmate' }).after;
    expect(s.streak).toEqual({ current: 0, best: 3 });
  });

  it('mastery stars', () => {
    expect(masteryStars(undefined)).toBe(0);
    expect(masteryStars(3)).toBe(1);
    expect(masteryStars(6)).toBe(3);
  });

  it('does not mutate the previous state', () => {
    const s = emptyProgress();
    applyGameResult(s, base);
    expect(s).toEqual(emptyProgress());
  });
});
