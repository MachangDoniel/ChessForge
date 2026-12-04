import { STANDARD_GEOMETRY } from '../engine/geometry';
import { STANDARD_RULES, type VariantDefinition } from '../engine/variant';

export const AMAZON: VariantDefinition = {
  id: 'amazon',
  name: 'Amazon Chess',
  tagline: 'Queen + Knight in one piece. Pure, glorious chaos.',
  geometry: STANDARD_GEOMETRY,
  pieces: ['king', 'amazon', 'rook', 'bishop', 'knight', 'pawn'],
  startFen: 'rnbmkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBMKBNR w KQkq - 0 1',
  promotion: ['amazon', 'rook', 'bishop', 'knight'],
  rules: STANDARD_RULES,
  featuredPiece: 'amazon',
  difficulty: 'Wild',
  instructions: [
    { heading: 'What changes', body: 'Each queen is replaced by the Amazon. Everything else is classic chess.' },
    { heading: 'The Amazon', body: 'Moves like a Queen (any distance in a straight line or diagonal) OR jumps like a Knight. It is the most powerful piece in ChessForge and can checkmate a lone king all by itself.' },
    { heading: 'Promotion', body: 'Pawns promote to an Amazon, Rook, Bishop or Knight. There are no queens in this mode.' },
    { heading: 'Strategy tip', body: 'The Amazon covers knight squares a queen cannot. Before every move, check every L-shaped jump around your king — forks come out of nowhere.' },
  ],
};
