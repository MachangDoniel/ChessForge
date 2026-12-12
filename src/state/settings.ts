import { create } from 'zustand';
import { configureSound } from '../audio/sounds';
import { load, save } from './storage';
import { BOARD_THEMES, DEFAULT_BOARD_THEME, DEFAULT_PIECE_SET, PIECE_SETS } from '../ui/themes';

/** Id from BOARD_THEMES (src/ui/themes.ts). */
export type BoardTheme = string;
export type AnimationSpeed = 'off' | 'fast' | 'normal' | 'slow';

export interface Settings {
  sound: boolean;
  volume: number;
  showLegalMoves: boolean;
  showCoordinates: boolean;
  animation: AnimationSpeed;
  boardTheme: BoardTheme;
  /** Id from PIECE_SETS (src/ui/themes.ts). */
  pieceSet: string;
  autoFlipLocal: boolean;
  haptics: boolean;
  /** Admin unlocked via the password in Settings (local device only). */
  adminUnlocked: boolean;
  /** Admin: show the engine's suggested move during local games. */
  moveHints: boolean;
  /** Admin: search limits for suggestions. */
  hintDepth: number;
  hintTimeMs: number;
  /** Admin: replace the bot level's depth/time with botDepth/botTimeMs. */
  botOverride: boolean;
  botDepth: number;
  botTimeMs: number;
}

const KEY = 'chessforge.settings.v1';
const DEFAULTS: Settings = {
  sound: true, volume: 0.7, showLegalMoves: true, showCoordinates: true, animation: 'normal',
  boardTheme: DEFAULT_BOARD_THEME, pieceSet: DEFAULT_PIECE_SET, autoFlipLocal: false, haptics: true,
  adminUnlocked: false, moveHints: true,
  hintDepth: 20, hintTimeMs: 3000, botOverride: false, botDepth: 4, botTimeMs: 1000,
};

export const ANIMATION_MS: Record<AnimationSpeed, number> = { off: 0, fast: 110, normal: 190, slow: 320 };

interface SettingsStore extends Settings {
  set: (patch: Partial<Settings>) => void;
}

export const useSettings = create<SettingsStore>((setState, get) => {
  const initial = { ...DEFAULTS, ...load<Partial<Settings>>(KEY, {}) };
  // Themes from older versions (forge, ocean, ...) fall back to the defaults.
  if (!BOARD_THEMES.some((t) => t.id === initial.boardTheme)) initial.boardTheme = DEFAULT_BOARD_THEME;
  if (!PIECE_SETS.some((t) => t.id === initial.pieceSet)) initial.pieceSet = DEFAULT_PIECE_SET;
  configureSound({ enabled: initial.sound, volume: initial.volume });
  return {
    ...initial,
    set: (patch) => {
      setState(patch);
      const { set: _ignored, ...rest } = get();
      void _ignored;
      save(KEY, rest);
      configureSound({ enabled: rest.sound, volume: rest.volume });
    },
  };
});
