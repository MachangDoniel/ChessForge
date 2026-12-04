import { create } from 'zustand';
import { configureSound } from '../audio/sounds';
import { load, save } from './storage';

export type BoardTheme = 'forge' | 'ocean' | 'emerald' | 'midnight';
export type AnimationSpeed = 'off' | 'fast' | 'normal' | 'slow';

export interface Settings {
  sound: boolean;
  volume: number;
  showLegalMoves: boolean;
  showCoordinates: boolean;
  animation: AnimationSpeed;
  boardTheme: BoardTheme;
  autoFlipLocal: boolean;
  haptics: boolean;
}

const KEY = 'chessforge.settings.v1';
const DEFAULTS: Settings = {
  sound: true, volume: 0.7, showLegalMoves: true, showCoordinates: true, animation: 'normal',
  boardTheme: 'forge', autoFlipLocal: false, haptics: true,
};

export const ANIMATION_MS: Record<AnimationSpeed, number> = { off: 0, fast: 110, normal: 190, slow: 320 };

interface SettingsStore extends Settings {
  set: (patch: Partial<Settings>) => void;
}

export const useSettings = create<SettingsStore>((setState, get) => {
  const initial = { ...DEFAULTS, ...load<Partial<Settings>>(KEY, {}) };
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
