import { STANDARD_GEOMETRY } from '../engine/geometry';
import { STANDARD_RULES, type VariantDefinition } from '../engine/variant';

export const CLASSIC: VariantDefinition = {
  id: 'classic',
  name: 'Classic Chess',
  tagline: 'The timeless original. Sharpen your fundamentals.',
  geometry: STANDARD_GEOMETRY,
  pieces: ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'],
  startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  promotion: ['queen', 'rook', 'bishop', 'knight'],
  rules: STANDARD_RULES,
  difficulty: 'Familiar',
  instructions: [
    { heading: 'Goal', body: 'Checkmate the enemy king: attack it so that it has no escape.' },
    { heading: 'Special moves', body: 'Castling, en passant and pawn promotion all work as in standard chess.' },
    { heading: 'Draws', body: 'Stalemate, threefold repetition, the 50-move rule, insufficient material or agreement.' },
  ],
};
