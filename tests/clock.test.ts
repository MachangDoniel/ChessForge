import { describe, expect, it } from 'vitest';
import { ChessClock, formatClock } from '../src/clock/chessClock';

function fake() {
  let t = 1000;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe('ChessClock', () => {
  it("doesn't run before the first move, then switches sides and adds the increment", () => {
    const f = fake();
    const c = new ChessClock({ initialMs: 60_000, incrementMs: 2_000 }, f.now);
    f.advance(5_000);
    expect(c.timeLeft(0)).toBe(60_000);
    expect(c.press()).toBe(true); // white's first move: free, no increment
    expect(c.active).toBe(1);
    f.advance(3_000);
    expect(c.timeLeft(1)).toBe(57_000);
    c.press();
    expect(c.timeLeft(1)).toBe(59_000);
    f.advance(1_500);
    expect(c.timeLeft(0)).toBe(58_500);
  });

  it('has no drift regardless of how often it is read', () => {
    const f = fake();
    const c = new ChessClock({ initialMs: 60_000, incrementMs: 0 }, f.now);
    c.press();
    for (let i = 0; i < 10_000; i++) {
      f.advance(1.7);
      c.timeLeft(1);
    }
    expect(c.timeLeft(1)).toBeCloseTo(60_000 - 17_000, 6);
  });

  it('pause and resume exclude paused time', () => {
    const f = fake();
    const c = new ChessClock({ initialMs: 10_000, incrementMs: 0 }, f.now);
    c.press();
    f.advance(2_000);
    c.pause();
    f.advance(100_000);
    expect(c.timeLeft(1)).toBe(8_000);
    expect(c.checkFlag()).toBeNull();
    c.resume();
    f.advance(1_000);
    expect(c.timeLeft(1)).toBe(7_000);
  });

  it('flags exactly at expiry and rejects late moves', () => {
    const f = fake();
    const c = new ChessClock({ initialMs: 5_000, incrementMs: 0 }, f.now);
    c.press();
    f.advance(4_999);
    expect(c.checkFlag()).toBeNull();
    expect(c.msUntilFlag()).toBe(1);
    f.advance(1);
    expect(c.checkFlag()).toBe(1);
    expect(c.press()).toBe(false);
  });

  it('a move made after the flag fell (but before a check) is rejected', () => {
    const f = fake();
    const c = new ChessClock({ initialMs: 5_000, incrementMs: 3_000 }, f.now);
    c.press();
    f.advance(6_000);
    expect(c.press()).toBe(false);
    expect(c.flagged).toBe(1);
  });

  it('snapshot / restore', () => {
    const f = fake();
    const c = new ChessClock({ initialMs: 10_000, incrementMs: 0 }, f.now);
    c.press();
    f.advance(1_000);
    const snap = c.snapshot();
    c.press();
    f.advance(4_000);
    c.restore(snap);
    expect(c.active).toBe(1);
    expect(c.timeLeft(1)).toBe(9_000);
    expect(c.timeLeft(0)).toBe(10_000);
  });

  it('formats', () => {
    expect(formatClock(600_000)).toBe('10:00');
    expect(formatClock(61_001)).toBe('1:02');
    expect(formatClock(9_950)).toBe('9.9');
    expect(formatClock(3_600_000)).toBe('1:00:00');
  });
});
