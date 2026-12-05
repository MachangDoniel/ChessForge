import { afterAll, describe, expect, it, vi } from 'vitest';

// A public (production) build with no RevenueCat key: Pro can't be bought, even a stale demo flag is ignored.
const mem = new Map<string, string>([['chessforge.demoPro.v1', 'true']]);
globalThis.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
} as Storage;

vi.stubEnv('DEV', false);
vi.stubEnv('PROD', true);
vi.stubEnv('VITE_RC_WEB_KEY', '');
vi.stubEnv('VITE_PRO_DEMO', '');
vi.resetModules();
const { usePro } = await import('../src/monetization/purchases');
const { demoUnlockAllowed, purchasesMode } = await import('../src/monetization/config');

afterAll(() => vi.unstubAllEnvs());

describe('monetization (public build, no store yet)', () => {
  it('shows Pro as unavailable', () => {
    expect(purchasesMode).toBe('demo');
    expect(demoUnlockAllowed).toBe(false);
    const s = usePro.getState();
    expect(s.available).toBe(false);
    expect(s.plans).toEqual([]);
    expect(s.isPro).toBe(false);
  });

  it('cannot unlock Pro for free', async () => {
    expect(await usePro.getState().purchase('yearly')).toBe(false);
    await usePro.getState().restore();
    expect(usePro.getState().isPro).toBe(false);
  });
});
