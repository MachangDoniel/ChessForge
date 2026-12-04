import { create } from 'zustand';
import { applyGameResult, emptyProgress, PROGRESS_VERSION, type GameSummary, type ProgressState, type Reward } from '../progression/progression';
import { load, save } from './storage';

export const AVATARS = ['🦁', '🐯', '🐼', '🦄', '🐸', '🐙', '🦖', '🐧', '🦝', '🐲', '🤖', '🧙', '🥷', '🧑‍🚀', '🦸', '👾'];

export interface Profile {
  name: string;
  avatar: string;
  onboarded: boolean;
}

const PROFILE_KEY = 'chessforge.profile.v1';
const PROGRESS_KEY = 'chessforge.progress.v1';

interface ProfileStore {
  profile: Profile;
  progress: ProgressState;
  setProfile: (p: Partial<Profile>) => void;
  recordGame: (g: GameSummary) => Reward;
  resetProgress: () => void;
}

function loadProgress(): ProgressState {
  const p = load<ProgressState | null>(PROGRESS_KEY, null);
  return p && p.version === PROGRESS_VERSION ? { ...emptyProgress(), ...p } : emptyProgress();
}

export const useProfile = create<ProfileStore>((set, get) => ({
  profile: { name: 'Challenger', avatar: '🦁', onboarded: false, ...load<Partial<Profile>>(PROFILE_KEY, {}) },
  progress: loadProgress(),
  setProfile: (patch) => {
    const profile = { ...get().profile, ...patch };
    set({ profile });
    save(PROFILE_KEY, profile);
  },
  recordGame: (g) => {
    const reward = applyGameResult(get().progress, g);
    set({ progress: reward.after });
    save(PROGRESS_KEY, reward.after);
    return reward;
  },
  resetProgress: () => {
    set({ progress: emptyProgress() });
    save(PROGRESS_KEY, emptyProgress());
  },
}));
