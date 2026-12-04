import { create } from 'zustand';
import { load, save } from './storage';
import type { GameConfig } from './session';

export type Screen = 'home' | 'game';
/** Overlay panels that can open from anywhere (nav rail, home, game). */
export type Panel = null | 'settings' | 'trophies';

export interface LastSetup {
  opponent: 'ai' | 'local';
  aiLevel: number;
  color: 'white' | 'black' | 'random';
  timeControlId: string;
}

const SETUP_KEY = 'chessforge.lastSetup.v1';
const SEEN_KEY = 'chessforge.seenVariants.v1';

interface UiStore {
  screen: Screen;
  panel: Panel;
  /** Variant whose new-game sheet is open on the home screen. */
  setupFor: string | null;
  lastSetup: LastSetup;
  seenVariants: string[];
  go: (screen: Screen) => void;
  openPanel: (panel: Panel) => void;
  openSetup: (variantId: string | null) => void;
  rememberSetup: (s: LastSetup) => void;
  markSeen: (variantId: string) => void;
}

export const useUi = create<UiStore>((set, get) => ({
  screen: 'home',
  panel: null,
  setupFor: null,
  lastSetup: load<LastSetup>(SETUP_KEY, { opponent: 'ai', aiLevel: 2, color: 'white', timeControlId: '10+0' }),
  seenVariants: load<string[]>(SEEN_KEY, []),
  go: (screen) => set({ screen }),
  openPanel: (panel) => set({ panel }),
  openSetup: (setupFor) => set({ setupFor }),
  rememberSetup: (lastSetup) => {
    set({ lastSetup });
    save(SETUP_KEY, lastSetup);
  },
  markSeen: (id) => {
    const seenVariants = [...new Set([...get().seenVariants, id])];
    set({ seenVariants });
    save(SEEN_KEY, seenVariants);
  },
}));

export function configFromSetup(variantId: string, s: LastSetup): GameConfig {
  const humanColor = s.color === 'white' ? 0 : s.color === 'black' ? 1 : (Math.random() < 0.5 ? 0 : 1);
  return { variantId, opponent: s.opponent, aiLevel: s.aiLevel, humanColor, timeControlId: s.timeControlId };
}
