import type { Move } from './move';
import type { Position } from './position';

/** Counts leaf nodes of the legal move tree to `depth`. The standard correctness test for move generators. */
export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves: Move[] = [];
  pos.generatePseudo(moves);
  const us = pos.side;
  let nodes = 0;
  for (const m of moves) {
    pos.make(m);
    if (!pos.isAttacked(pos.kingSq[us], pos.side)) nodes += depth === 1 ? 1 : perft(pos, depth - 1);
    pos.unmake();
  }
  return nodes;
}
