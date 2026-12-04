import { STANDARD_GEOMETRY } from '../engine/geometry';
import { STANDARD_RULES, type VariantDefinition } from '../engine/variant';

export const ARCHBISHOP: VariantDefinition = {
  id: 'archbishop',
  name: 'Archbishop Chess',
  tagline: 'Bishop + Knight. Sneaky diagonals with a leaping twist.',
  geometry: STANDARD_GEOMETRY,
  pieces: ['king', 'archbishop', 'rook', 'bishop', 'knight', 'pawn'],
  startFen: 'rnbakbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBAKBNR w KQkq - 0 1',
  promotion: ['archbishop', 'rook', 'bishop', 'knight'],
  rules: STANDARD_RULES,
  featuredPiece: 'archbishop',
  difficulty: 'Moderate',
  instructions: [
    { heading: 'What changes', body: 'Each queen is replaced by the Archbishop. Everything else is classic chess.' },
    { heading: 'The Archbishop', body: 'Moves like a Bishop (any distance diagonally) OR jumps like a Knight. Unlike a bishop, it can reach squares of both colours.' },
    { heading: 'Promotion', body: 'Pawns promote to an Archbishop, Rook, Bishop or Knight. There are no queens in this mode.' },
    { heading: 'Strategy tip', body: 'The Archbishop is a little weaker than a queen (about 7 pawns vs 9) but excels at close-range attacks and forks. Keep it near the action.' },
  ],
};
