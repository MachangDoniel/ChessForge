import { STANDARD_GEOMETRY } from '../engine/geometry';
import { STANDARD_RULES, type VariantDefinition } from '../engine/variant';

export const CHANCELLOR: VariantDefinition = {
  id: 'chancellor',
  name: 'Chancellor Chess',
  tagline: 'Rook + Knight. Heavy artillery that can jump the wall.',
  geometry: STANDARD_GEOMETRY,
  pieces: ['king', 'chancellor', 'rook', 'bishop', 'knight', 'pawn'],
  startFen: 'rnbckbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBCKBNR w KQkq - 0 1',
  promotion: ['chancellor', 'rook', 'bishop', 'knight'],
  rules: STANDARD_RULES,
  featuredPiece: 'chancellor',
  difficulty: 'Moderate',
  instructions: [
    { heading: 'What changes', body: 'Each queen is replaced by the Chancellor. Everything else is classic chess.' },
    { heading: 'The Chancellor', body: 'Moves like a Rook (any distance horizontally or vertically) OR jumps like a Knight.' },
    { heading: 'Promotion', body: 'Pawns promote to a Chancellor, Rook, Bishop or Knight. There are no queens in this mode.' },
    { heading: 'Strategy tip', body: 'The Chancellor is nearly as strong as a queen. Open files make it devastating, and its knight jump lets it join the fight before the position opens.' },
  ],
};
