import { describe, expect, it } from 'vitest';
import { think } from '../src/ai/think';
import { Game, PIECES } from '../src/engine';
import { getCompiledVariant, registerCustomVariant } from '../src/variants';
import { CustomError, buildPiece, estimateValue, parseCustomVariant } from '../src/variants/custom';

const dragon = buildPiece({ id: 'cp-dragon', name: 'Dragon', letter: 'D', look: 'knight', blocks: [{ block: 'bishop', range: 2 }, { block: 'camel' }] });

/** A classic setup with the queens replaced by Dragons. */
function dragonVariant(overrides: Record<string, unknown> = {}) {
  return {
    id: 'custom-dragons', name: 'Dragons', startFen: 'rnbdkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBDKBNR w KQkq - 0 1',
    pieces: ['king', 'rook', 'bishop', 'knight', 'pawn', 'cp-dragon'], promotion: ['rook', 'bishop', 'knight', 'cp-dragon'],
    rules: { castling: true, enPassant: true, fiftyMoveRule: true }, customPieces: [dragon], ...overrides,
  };
}

describe('custom pieces', () => {
  it('builds a piece from move blocks with a readable description', () => {
    expect(dragon.movement).toHaveLength(2);
    expect(dragon.movement[0]).toMatchObject({ kind: 'slide', maxRange: 2 });
    expect(dragon.description).toBe('Slides diagonally (like a bishop), up to 2 squares or jumps 1 and 3 squares (camel).');
  });

  it('estimates values close to the standard ones', () => {
    expect(estimateValue(PIECES.knight.movement)).toBeGreaterThan(250);
    expect(estimateValue(PIECES.knight.movement)).toBeLessThan(400);
    expect(estimateValue(PIECES.rook.movement)).toBeGreaterThan(450);
    expect(estimateValue(PIECES.rook.movement)).toBeLessThan(800);
    expect(estimateValue(PIECES.queen.movement)).toBeGreaterThan(estimateValue(PIECES.rook.movement));
  });

  it('refuses taken letters, empty movement and bad ranges', () => {
    const base = { id: 'cp-abcd', name: 'Thing', letter: 'D', look: 'rook', blocks: [{ block: 'rook' }] };
    expect(() => buildPiece({ ...base, letter: 'Q' })).toThrow(CustomError);
    expect(() => buildPiece({ ...base, blocks: [] })).toThrow(/at least one/);
    expect(() => buildPiece({ ...base, blocks: [{ block: 'rook', range: 9 }] })).toThrow(/range/);
    expect(() => buildPiece({ ...base, blocks: [{ block: 'knight', range: 2 }] })).toThrow(/range/);
  });
});

describe('custom variants', () => {
  it('accepts a sound setup (JSON round trip, as in a share link)', () => {
    const def = parseCustomVariant(JSON.parse(JSON.stringify(dragonVariant())));
    expect(def.customPieces?.[0].name).toBe('Dragon');
    expect(def.featuredPiece).toBe('cp-dragon');
  });

  it.each([
    ['a missing king', { startFen: 'rnbdkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBD1BNR w kq - 0 1', rules: {} }, /king/],
    ['a king in check', { startFen: '4k3/8/8/8/8/8/4r3/4K3 w - - 0 1', rules: {} }, /check/],
    ['pawns on the back rank', { startFen: 'Pnbdkbnr/pppppppp/8/8/8/8/1PPPPPPP/RNBDKBNR w - - 0 1', rules: {} }, /Pawns/],
    ['an unknown piece', { pieces: ['king', 'pawn', 'cp-ghost'] }, /Unknown piece/],
    ['a bad id', { id: '../../etc' }, /id/],
  ])('rejects %s', (_name, overrides, error) => {
    expect(() => parseCustomVariant(dragonVariant(overrides))).toThrow(error);
  });

  it('rejects hostile movement data', () => {
    const evil = { ...dragon, movement: [{ kind: 'slide', vectors: [[0, 99]], mode: 'move+capture' }] };
    expect(() => parseCustomVariant(dragonVariant({ customPieces: [evil] }))).toThrow(CustomError);
    const many = { ...dragon, movement: Array.from({ length: 50 }, () => dragon.movement[0]) };
    expect(() => parseCustomVariant(dragonVariant({ customPieces: [many] }))).toThrow(CustomError);
  });

  it('plays against the AI with a custom piece', () => {
    const def = parseCustomVariant(dragonVariant());
    registerCustomVariant(def);
    const cv = getCompiledVariant(def.id);
    let g = new Game(cv, def.startFen, []);
    for (let i = 0; i < 6 && !g.status(); i++) {
      const r = think(cv, { variantId: def.id, startFen: def.startFen, moves: g.uciHistory, level: 2, seed: i });
      g = new Game(cv, def.startFen, [...g.uciHistory, r.uci]);
    }
    expect(g.uciHistory.length).toBeGreaterThan(0);
  });
});
