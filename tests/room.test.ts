import { describe, expect, it } from 'vitest';
import { RoomError, checkFlag, createRoom, flagDueAt, handle, join, snapshot, type RoomState } from '../src/net/room';
import type { ClientMessage } from '../src/net/protocol';

const A = 'cf_' + 'a'.repeat(24);
const B = 'cf_' + 'b'.repeat(24);
const C = 'cf_' + 'c'.repeat(24);
const rnd = () => 0.1;

function seated(tc = '3+2', color: 'white' | 'black' | 'random' = 'white'): RoomState {
  let s = createRoom('ABC234', { variantId: 'classic', timeControlId: tc, color, name: 'Alice', playerId: A }, 0);
  s = join(s, A, 'Alice', rnd).state;
  s = join(s, B, 'Bob', rnd).state;
  return s;
}
const send = (s: RoomState, color: 0 | 1 | null, msg: ClientMessage, now = 1000) => handle(s, color, msg, now);
const move = (uci: string, ply: number): ClientMessage => ({ type: 'move', uci, ply });

describe('online room', () => {
  it('seats the creator on their colour and the guest on the other; others watch', () => {
    let s = createRoom('ABC234', { variantId: 'amazon', timeControlId: 'none', color: 'black', name: 'Alice', playerId: A }, 0);
    // The guest arrives first but the creator's seat stays free.
    const g = join(s, B, 'Bob', rnd);
    expect(g.color).toBe(0);
    s = join(g.state, A, 'Alice', rnd).state;
    expect(s.seats[1]?.name).toBe('Alice');
    expect(join(s, C, 'Carol', rnd).color).toBeNull();
    // Reconnecting keeps your seat.
    expect(join(s, A, 'Alice again', rnd).color).toBe(1);
  });

  it('rejects illegal, out-of-turn, stale and spectator moves', () => {
    const s = seated();
    expect(() => send(s, 0, move('e2e5', 0))).toThrow(RoomError);
    expect(() => send(s, 1, move('e7e5', 0))).toThrow(/turn/);
    expect(() => send(s, null, move('e2e4', 0))).toThrow(/watching/);
    const s2 = send(s, 0, move('e2e4', 0));
    expect(() => send(s2, 1, move('e7e5', 0))).toThrow(/Out of date/);
    expect(send(s2, 1, move('e7e5', 1)).moves).toEqual(['e2e4', 'e7e5']);
  });

  it('runs the clock after the first move, adds increment and flags on time', () => {
    let s = seated('3+2');
    s = send(s, 0, move('e2e4', 0), 5_000);
    expect(s.remaining).toEqual([180_000, 180_000]);
    s = send(s, 1, move('e7e5', 1), 15_000);
    expect(s.remaining[1]).toBe(180_000 - 10_000 + 2_000);
    expect(flagDueAt(s)).toBe(15_000 + 180_000);
    expect(checkFlag(s, 100_000).result).toBeNull();
    const flagged = checkFlag(s, 15_000 + 180_000);
    expect(flagged.result).toEqual({ winner: 1, reason: 'timeout' });
    expect(snapshot(flagged, 999_999, 0, [true, true]).clock![0]).toBe(0);
  });

  it('ends by checkmate, resignation and agreed draw', () => {
    let s = seated('none');
    ['f2f3', 'e7e5', 'g2g4', 'd8h4'].forEach((u, i) => (s = send(s, (i % 2) as 0 | 1, move(u, i))));
    expect(s.result).toEqual({ winner: 1, reason: 'checkmate' });

    expect(send(seated(), 0, { type: 'resign' }).result).toEqual({ winner: 1, reason: 'resignation' });

    let d = send(seated(), 0, { type: 'draw-offer' });
    expect(send(d, 0, { type: 'draw-answer', accept: true }).result).toBeNull();
    d = send(d, 1, { type: 'draw-answer', accept: true });
    expect(d.result).toEqual({ winner: null, reason: 'agreement' });
  });

  it('starts a rematch with colours swapped once both agree', () => {
    let s = send(seated(), 0, { type: 'resign' });
    s = send(s, 0, { type: 'rematch' });
    expect(s.round).toBe(1);
    s = send(s, 1, { type: 'rematch' });
    expect(s.round).toBe(2);
    expect(s.seats[0]?.name).toBe('Bob');
    expect(s.result).toBeNull();
    expect(s.moves).toEqual([]);
  });

  it('cleans chat text and only lets players chat', () => {
    const s = send(seated(), 1, { type: 'chat', text: '  good\nluck  ' });
    expect(s.chat[0]).toMatchObject({ color: 1, name: 'Bob', text: 'good luck' });
    expect(() => send(s, null, { type: 'chat', text: 'hi' })).toThrow(RoomError);
  });

  it('plays custom variants and refuses broken ones', () => {
    const custom = {
      id: 'custom-net1', name: 'Knights', startFen: '4k3/8/8/8/8/8/8/1N2K1N1 w - - 0 1',
      pieces: ['king', 'knight'], promotion: [], rules: {}, customPieces: [],
    };
    let s = createRoom('ZZZ999', { customVariant: custom, timeControlId: 'none', color: 'white', name: 'A', playerId: A }, 0);
    s = join(join(s, A, 'A', rnd).state, B, 'B', rnd).state;
    expect(send(s, 0, move('b1c3', 0)).moves).toEqual(['b1c3']);
    expect(() => createRoom('ZZZ998', { customVariant: { ...custom, startFen: '8/8/8/8/8/8/8/8 w - - 0 1' }, timeControlId: 'none', color: 'white', name: 'A', playerId: A }, 0)).toThrow(RoomError);
    expect(() => createRoom('ZZZ997', { variantId: 'nope', timeControlId: 'none', color: 'white', name: 'A', playerId: A }, 0)).toThrow(/mode/);
  });
});
