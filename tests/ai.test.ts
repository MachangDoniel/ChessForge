import { describe, expect, it } from 'vitest';
import { think } from '../src/ai/think';
import { Searcher } from '../src/ai/search';
import { Game, moveFromUci, moveToUci } from '../src/engine';
import { getCompiledVariant, VARIANTS } from '../src/variants';

const cv = getCompiledVariant;

describe('AI', () => {
  it.each([
    ['classic', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8'],
    ['amazon', '7k/8/5K2/8/8/8/8/6M1 w - - 0 1', 'g1g7'],
    ['archbishop', 'k7/2K5/8/8/8/8/8/7A w - - 0 1', 'h1b8'],
    ['chancellor', '6k1/5ppp/8/8/8/8/8/C5K1 w - - 0 1', 'a1a8'],
  ])('%s: finds mate in one at every level', (id, fen, mate) => {
    for (let level = 1; level <= 6; level++) {
      const r = think(cv(id), { variantId: id, startFen: fen, moves: [], level, seed: level });
      const g = new Game(cv(id), fen, [r.uci]);
      expect(g.status()?.reason, `level ${level} played ${r.uci} (expected ${mate})`).toBe('checkmate');
    }
  });

  it('finds a mate in two (classic, level 6)', () => {
    // Back-rank: 1.Rxd8+ Rxd8 2.Rxd8#
    const fen = '3r2k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1';
    const r = think(cv('classic'), { variantId: 'classic', startFen: fen, moves: [], level: 6 });
    expect(r.score).toBeGreaterThan(29000);
  });

  it('never returns an illegal move in random games across variants (fuzz)', () => {
    for (const v of VARIANTS) {
      const g = new Game(cv(v.id));
      for (let ply = 0; ply < 40 && !g.status(); ply++) {
        const legal = g.legalMoves();
        if (ply % 2 === 0) {
          const r = think(cv(v.id), { variantId: v.id, startFen: v.startFen, moves: g.uciHistory, level: 3, seed: ply });
          const m = moveFromUci(g.positionCopy(), r.uci, legal);
          expect(m, `${v.id} ply ${ply}: ${r.uci}`).not.toBeNull();
          g.play(m!);
        } else {
          g.play(legal[(ply * 7919) % legal.length]);
        }
      }
    }
  });

  it('respects the time budget', () => {
    const t0 = Date.now();
    const r = think(cv('amazon'), { variantId: 'amazon', startFen: VARIANTS[1].startFen, moves: [], level: 6, clock: { remainingMs: 15_000, incrementMs: 0 } });
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(r.depth).toBeGreaterThanOrEqual(3);
  });

  it('search leaves the position untouched', () => {
    const g = new Game(cv('chancellor'));
    const pos = g.positionCopy();
    const fen = pos.toFen();
    new Searcher(pos).search(pos, { maxDepth: 4, timeMs: 2000 });
    expect(pos.toFen()).toBe(fen);
    expect(moveToUci(pos, pos.legalMoves()[0])).toBeTruthy();
  });
});
