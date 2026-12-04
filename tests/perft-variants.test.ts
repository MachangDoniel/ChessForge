import { describe, expect, it } from 'vitest';
import amazon from './fixtures/perft/amazon.json';
import archbishop from './fixtures/perft/archbishop.json';
import chancellor from './fixtures/perft/chancellor.json';
import { perft } from '../src/engine/perft';
import { Position } from '../src/engine/position';
import { getCompiledVariant, getVariant } from '../src/variants';

// Reference counts generated offline by Fairy-Stockfish (tools/fsf-perft.py).
for (const fixture of [amazon, archbishop, chancellor]) {
  describe(`${fixture.variant} perft vs Fairy-Stockfish`, () => {
    const cv = getCompiledVariant(fixture.variant);
    it('start position matches the variant definition', () => {
      expect(fixture.cases[0].fen.split(' ')[0]).toBe(getVariant(fixture.variant).startFen.split(' ')[0]);
    });
    for (const c of fixture.cases) {
      it(c.name, () => {
        const pos = Position.fromFen(cv, c.fen);
        c.counts.forEach((n, i) => expect(perft(pos, i + 1), `${c.name} depth ${i + 1}`).toBe(n));
      });
    }
  });
}
