import { describe, expect, it } from 'vitest';
import { Game, Position, boardResult, hasMatingMaterial, moveFromUci, moveToSan, parseSquare, timeoutResult } from '../src/engine';
import { getCompiledVariant } from '../src/variants';

const cv = (id: string) => getCompiledVariant(id);
const sq = (n: string) => parseSquare(cv('classic').geometry, n)!;
const play = (g: Game, ...ucis: string[]) => {
  for (const u of ucis) {
    const m = moveFromUci(g.positionCopy(), u, g.legalMoves());
    if (m === null) throw new Error(`illegal ${u}`);
    g.play(m);
  }
};

describe('game results', () => {
  it("fool's mate is checkmate with SAN suffix #", () => {
    const g = new Game(cv('classic'));
    play(g, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
    expect(g.lastMove!.san).toBe('Qh4#');
    expect(g.status()).toEqual({ winner: 1, reason: 'checkmate' });
  });

  it('stalemate', () => {
    const p = Position.fromFen(cv('classic'), '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(boardResult(p)).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('threefold repetition', () => {
    const g = new Game(cv('classic'));
    play(g, 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1');
    expect(g.status()).toBeNull();
    play(g, 'f6g8');
    expect(g.status()).toEqual({ winner: null, reason: 'repetition' });
  });

  it('fifty-move rule', () => {
    const p = Position.fromFen(cv('classic'), '4k3/8/8/8/8/8/8/R3K3 w - - 100 80');
    expect(boardResult(p)?.reason).toBe('fifty-move');
  });

  it.each([
    ['4k3/8/8/8/8/8/8/4K3 w - - 0 1', true],
    ['4k3/8/8/8/8/8/8/4KN2 w - - 0 1', true],
    ['4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1', false],
    ['4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1', true],
    ['4k3/8/8/8/8/8/8/4KR2 w - - 0 1', false],
  ])('insufficient material %s → %s', (fen, dead) => {
    const p = Position.fromFen(cv('classic'), fen);
    expect(boardResult(p)?.reason === 'insufficient-material').toBe(dead);
  });

  it('a lone hybrid is mating material', () => {
    for (const [id, L] of [['amazon', 'M'], ['archbishop', 'A'], ['chancellor', 'C']]) {
      const p = Position.fromFen(cv(id), `4k3/8/8/8/8/8/8/3${L}K3 w - - 0 1`);
      expect(boardResult(p)).toBeNull();
      expect(hasMatingMaterial(p, 0)).toBe(true);
    }
  });

  it('timeout against a bare king with only a knight is a draw', () => {
    const p = Position.fromFen(cv('classic'), '4k3/8/8/8/8/8/8/4KN2 b - - 0 1');
    expect(timeoutResult(p, 1)).toEqual({ winner: null, reason: 'timeout-vs-insufficient-material' });
    const q = Position.fromFen(cv('classic'), '4k3/8/8/8/8/8/8/4KQ2 b - - 0 1');
    expect(timeoutResult(q, 1)).toEqual({ winner: 0, reason: 'timeout' });
  });
});

describe('hybrid pieces', () => {
  it('archbishop gives check through its knight component', () => {
    const p = Position.fromFen(cv('archbishop'), '4k3/8/3A4/8/8/8/8/4K3 b - - 0 1');
    expect(p.inCheck()).toBe(true);
  });
  it('chancellor gives check through its knight component but not diagonally', () => {
    expect(Position.fromFen(cv('chancellor'), '4k3/2C5/8/8/8/8/8/4K3 b - - 0 1').inCheck()).toBe(true);
    expect(Position.fromFen(cv('chancellor'), '4k3/3C4/8/8/8/8/8/K7 b - - 0 1').inCheck()).toBe(false);
  });
  it('amazon delivers a solo checkmate', () => {
    const g = new Game(cv('amazon'), '7k/8/5K2/8/8/8/8/6M1 w - - 0 1');
    play(g, 'g1g7');
    expect(g.lastMove!.san).toBe('Mg7#');
    expect(g.status()?.reason).toBe('checkmate');
  });
  it('promotion offers exactly the variant promotion pieces', () => {
    for (const [id, letters] of [['classic', 'QRBN'], ['amazon', 'MRBN'], ['archbishop', 'ARBN'], ['chancellor', 'CRBN']]) {
      const g = new Game(cv(id), '8/P6k/8/8/8/8/8/K7 w - - 0 1');
      const promos = g.movesBetween(sq('a7'), sq('a8'));
      const sans = promos.map((m) => moveToSan(g.positionCopy(), m, g.legalMoves()));
      expect(sans.map((s) => s.split('=')[1][0]).join('')).toBe(letters);
    }
  });
});

describe('notation & history', () => {
  it('SAN disambiguation, castling and en passant', () => {
    const g = new Game(cv('classic'), 'r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 0 1');
    const san = (u: string) => moveToSan(g.positionCopy(), moveFromUci(g.positionCopy(), u)!);
    expect(san('e1g1')).toBe('O-O');
    expect(san('e1c1')).toBe('O-O-O');
    expect(san('e5d6')).toBe('exd6');
    expect(san('a1d1')).toBe('Rd1');
    expect(san('a1a8')).toBe('Rxa8+');
    const d = new Game(cv('classic'), 'R7/7k/8/8/8/8/8/R3K3 w - - 0 1');
    expect(moveToSan(d.positionCopy(), moveFromUci(d.positionCopy(), 'a1a4')!)).toBe('R1a4');
    const n = new Game(cv('classic'), '7k/8/8/8/8/8/8/1N2KN2 w - - 0 1');
    expect(moveToSan(n.positionCopy(), moveFromUci(n.positionCopy(), 'b1d2')!)).toBe('Nbd2');
  });

  it('undo/redo restores positions exactly and new moves truncate redo', () => {
    const g = new Game(cv('chancellor'));
    const fen0 = g.fen;
    play(g, 'e2e4', 'e7e5', 'd1e3');
    const fen3 = g.fen;
    g.undo(); g.undo(); g.undo();
    expect(g.fen).toBe(fen0);
    g.redo(); g.redo(); g.redo();
    expect(g.fen).toBe(fen3);
    g.undo();
    play(g, 'g1f3');
    expect(g.canRedo).toBe(false);
    expect(g.history.map((r) => r.san)).toEqual(['e4', 'e5', 'Nf3']);
  });

  it('rebuilds a game from a UCI history', () => {
    const g = new Game(cv('amazon'), undefined, ['e2e4', 'e7e5', 'd1h5']);
    expect(g.history.map((r) => r.san)).toEqual(['e4', 'e5', 'Mh5']);
  });
});
