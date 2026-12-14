import { create } from 'zustand';

interface DisguiseStore {
  isEnabled: boolean | null;
  isUnlockedThisSession: boolean;
  setEnabled: (enabled: boolean) => void;
  unlock: () => void;
  lock: () => void;
}

export const useDisguiseStore = create<DisguiseStore>((set) => ({
  isEnabled: false,
  isUnlockedThisSession: false,
  setEnabled: (isEnabled): void => set({ isEnabled }),
  unlock: (): void => set({ isUnlockedThisSession: true }),
  lock: (): void => set({ isUnlockedThisSession: false }),
}));
