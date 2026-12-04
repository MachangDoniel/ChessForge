/**
 * Keys come from Vite env vars at build time (.env.local locally, GitHub repo variables for
 * the Pages build). Missing or `demo_` values switch that feature to demo mode.
 */
const env = import.meta.env;

export const RC_WEB_KEY: string = env.VITE_RC_WEB_KEY ?? '';
export const ADSENSE_CLIENT: string = env.VITE_ADSENSE_CLIENT ?? '';
export const ADSENSE_SLOTS = {
  home: (env.VITE_ADSENSE_SLOT_HOME as string | undefined) ?? '',
  gameOver: (env.VITE_ADSENSE_SLOT_GAMEOVER as string | undefined) ?? '',
};

/** The RevenueCat entitlement that unlocks Pro; attach every Pro product to it. */
export const PRO_ENTITLEMENT = 'chessforge_pro';

export const purchasesMode: 'demo' | 'live' = /^rcb_/.test(RC_WEB_KEY) ? 'live' : 'demo';
export const adsMode: 'demo' | 'live' = /^ca-pub-\d+$/.test(ADSENSE_CLIENT) ? 'live' : 'demo';
