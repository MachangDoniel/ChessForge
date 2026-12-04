import { beforeEach, describe, expect, it } from 'vitest';

// Minimal localStorage for the node test environment.
const mem = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { periodLabel, usePro } = await import('../src/monetization/purchases');
const { purchasesMode, adsMode } = await import('../src/monetization/config');

describe('monetization (demo mode)', () => {
  beforeEach(() => {
    mem.clear();
    usePro.setState({ isPro: false, error: null });
  });

  it('runs in demo mode without real keys', () => {
    expect(purchasesMode).toBe('demo');
    expect(adsMode).toBe('demo');
    expect(usePro.getState().plans.map((p) => p.id)).toEqual(['monthly', 'yearly', 'lifetime']);
  });

  it('a demo purchase unlocks Pro and survives a restore', async () => {
    expect(await usePro.getState().purchase('yearly')).toBe(true);
    expect(usePro.getState().isPro).toBe(true);
    usePro.setState({ isPro: false });
    await usePro.getState().restore();
    expect(usePro.getState().isPro).toBe(true);
  });

  it('back to free removes the demo entitlement', async () => {
    await usePro.getState().purchase('monthly');
    usePro.getState().resetDemo();
    expect(usePro.getState().isPro).toBe(false);
    await usePro.getState().restore();
    expect(usePro.getState().isPro).toBe(false);
  });

  it('formats store periods', () => {
    expect(periodLabel('P1M')).toBe('per month');
    expect(periodLabel('P1Y')).toBe('per year');
    expect(periodLabel('P3M')).toBe('every 3 months');
    expect(periodLabel(null)).toBe('one-time');
  });
});
