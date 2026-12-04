import { describe, expect, it } from 'vitest';
import { MAX_PIECE_DESCRIPTION, MOVE_BLOCKS, buildPiece, parseCustomVariant } from '../src/variants/custom';

const variantWith = (piece: ReturnType<typeof buildPiece>) => ({
  id: 'custom-test01', name: 'My game', tagline: 'x', geometry: { files: 8, ranks: 8 },
  pieces: ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn', piece.id],
  startFen: `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB${piece.letter}KBNR w KQkq - 0 1`,
  promotion: ['rook', piece.id],
  rules: { castling: true, enPassant: true, fiftyMoveRule: true, repetitionCount: 3 },
  instructions: [], customPieces: [piece], difficulty: 'Wild',
});

describe('custom pieces', () => {
  it('any piece the editor can build survives the save/share check', () => {
    // Worst case: every move block, every slide limited (adds ", up to N squares" text).
    const blocks = MOVE_BLOCKS.map((b) => ({ block: b.id, range: b.ranged ? 7 : undefined }));
    for (let n = 1; n <= blocks.length; n++) {
      const piece = buildPiece({ id: 'cp-dragon01', name: 'Dragon', letter: 'D', look: 'knight', blocks: blocks.slice(0, n) });
      expect(piece.description.length).toBeLessThanOrEqual(MAX_PIECE_DESCRIPTION);
      expect(() => parseCustomVariant(JSON.parse(JSON.stringify(variantWith(piece))))).not.toThrow();
    }
  });

  it('names the problem when a shared piece is malformed', () => {
    const piece = buildPiece({ id: 'cp-dragon01', name: 'Dragon', letter: 'D', look: 'knight', blocks: [{ block: 'knight' }] });
    const bad = { ...variantWith(piece), customPieces: [{ ...piece, description: 'x'.repeat(MAX_PIECE_DESCRIPTION + 1) }] };
    expect(() => parseCustomVariant(bad)).toThrow('"Dragon" has a description that is too long.');
  });
});

describe('overlapping move blocks', () => {
  it('never generate the same move twice (would open a bogus promotion dialog)', async () => {
    const { compileVariant } = await import('../src/engine/compile');
    const { Position } = await import('../src/engine/position');
    const { moveFrom, moveTo } = await import('../src/engine/move');
    const ids = MOVE_BLOCKS.map((b) => b.id);
    for (let a = 0; a < ids.length; a++) {
      for (let b = a + 1; b < ids.length; b++) {
        const piece = buildPiece({ id: 'cp-dragon01', name: 'Dragon', letter: 'D', look: 'knight', blocks: [{ block: ids[a] }, { block: ids[b] }] });
        const def = parseCustomVariant(JSON.parse(JSON.stringify(variantWith(piece))));
        const cv = compileVariant(def);
        // Lone dragon in the centre with friendly/enemy blockers around it.
        const pos = Position.fromFen(cv, '4k3/8/2p1P3/3D4/1P3p2/8/8/4K3 w - - 0 1');
        const moves = pos.legalMoves().filter((m) => moveFrom(m) === 35);
        const keys = moves.map((m) => `${moveFrom(m)}-${moveTo(m)}`);
        expect(new Set(keys).size, `${ids[a]} + ${ids[b]}`).toBe(keys.length);
      }
    }
  });
});
