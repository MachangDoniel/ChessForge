import { create } from 'zustand';
import { guestId } from '../state/identity';
import { load, remove, save } from '../state/storage';
import { PRO_ENTITLEMENT, RC_WEB_KEY, demoUnlockAllowed, purchasesMode } from './config';

/**
 * ChessForge Pro.
 *  - demo mode (no real key): plans and prices are placeholders, "buying" unlocks Pro in this
 *    browser only and charges nothing. Only in dev/test builds (or VITE_PRO_DEMO=true);
 *    a public build without a key reports `available: false` ("Pro is coming soon").
 *  - live mode (VITE_RC_WEB_KEY = rcb_…): RevenueCat Web Billing. The `default` offering's
 *    packages are the plans; Pro = the `chessforge_pro` entitlement.
 */

export interface ProPlan {
  id: string;
  title: string;
  price: string;
  period: string;
  best?: boolean;
}

const DEMO_KEY = 'chessforge.demoPro.v1';
const demo = purchasesMode === 'demo';
const demoOn = demo && demoUnlockAllowed;
const DEMO_PLANS: ProPlan[] = [
  { id: 'monthly', title: 'Monthly', price: '$3.99', period: 'per month' },
  { id: 'yearly', title: 'Yearly', price: '$29.99', period: 'per year', best: true },
  { id: 'lifetime', title: 'Lifetime', price: '$59.99', period: 'one-time' },
];

type RcModule = typeof import('@revenuecat/purchases-js');
type RcPurchases = InstanceType<RcModule['Purchases']>;
type RcPackage = Awaited<ReturnType<RcPurchases['getOfferings']>>['all'][string]['availablePackages'][number];

interface ProStore {
  mode: 'demo' | 'live';
  /** False on a public build with no live store: Pro can't be bought yet. */
  available: boolean;
  ready: boolean;
  isPro: boolean;
  plans: ProPlan[];
  busy: boolean;
  error: string | null;
  init: () => Promise<void>;
  purchase: (planId: string) => Promise<boolean>;
  restore: () => Promise<void>;
  /** Demo mode only: go back to the free plan (for testing). */
  resetDemo: () => void;
}

let rc: RcPurchases | null = null;
const packages = new Map<string, RcPackage>();

/** ISO 8601 duration ("P1M", "P1Y", "P3M") → "per month", "per year", "every 3 months". */
export function periodLabel(iso: string | null): string {
  if (!iso) return 'one-time';
  const m = /^P(\d+)([DWMY])$/.exec(iso);
  if (!m) return iso;
  const unit = { D: 'day', W: 'week', M: 'month', Y: 'year' }[m[2] as 'D' | 'W' | 'M' | 'Y'];
  return m[1] === '1' ? `per ${unit}` : `every ${m[1]} ${unit}s`;
}

async function liveIsPro(): Promise<boolean> {
  const info = await rc!.getCustomerInfo();
  return PRO_ENTITLEMENT in info.entitlements.active;
}

export const usePro = create<ProStore>((set, get) => ({
  mode: purchasesMode,
  available: !demo || demoUnlockAllowed,
  ready: demo,
  isPro: demoOn ? load<boolean>(DEMO_KEY, false) : false,
  plans: demoOn ? DEMO_PLANS : [],
  busy: false,
  error: null,

  init: async () => {
    if (get().mode === 'demo' || rc) return;
    try {
      const { Purchases } = await import('@revenuecat/purchases-js');
      rc = Purchases.configure({ apiKey: RC_WEB_KEY, appUserId: guestId() });
      const offerings = await rc.getOfferings();
      const plans: ProPlan[] = [];
      for (const pkg of offerings.current?.availablePackages ?? []) {
        packages.set(pkg.identifier, pkg);
        const product = pkg.webBillingProduct;
        plans.push({
          id: pkg.identifier,
          title: product.title || pkg.identifier,
          price: product.currentPrice.formattedPrice,
          period: periodLabel(product.normalPeriodDuration),
          best: pkg.packageType === '$rc_annual',
        });
      }
      set({ plans, isPro: await liveIsPro(), ready: true });
    } catch (e) {
      set({ ready: true, error: e instanceof Error ? e.message : 'Could not reach the store.' });
    }
  },

  purchase: async (planId) => {
    set({ busy: true, error: null });
    try {
      if (get().mode === 'demo') {
        if (!demoUnlockAllowed) return false;
        save(DEMO_KEY, true);
        set({ isPro: true });
        return true;
      }
      const pkg = packages.get(planId);
      if (!rc || !pkg) throw new Error('This plan is not available right now.');
      const result = await rc.purchase({ rcPackage: pkg });
      const isPro = PRO_ENTITLEMENT in result.customerInfo.entitlements.active;
      set({ isPro });
      return isPro;
    } catch (e) {
      const cancelled = typeof e === 'object' && e !== null && 'errorCode' in e && (e as { errorCode: number }).errorCode === 1;
      if (!cancelled) set({ error: e instanceof Error ? e.message : 'Purchase failed.' });
      return false;
    } finally {
      set({ busy: false });
    }
  },

  restore: async () => {
    if (get().mode === 'demo') return set({ isPro: demoUnlockAllowed && load<boolean>(DEMO_KEY, false) });
    if (!rc) return;
    set({ busy: true });
    try {
      set({ isPro: await liveIsPro() });
    } finally {
      set({ busy: false });
    }
  },

  resetDemo: () => {
    if (get().mode !== 'demo') return;
    remove(DEMO_KEY);
    set({ isPro: false });
  },
}));
