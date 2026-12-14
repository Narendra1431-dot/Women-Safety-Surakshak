import { create } from 'zustand';
import { type CalculatorState, initialCalculatorState } from '@/utils/calculator.utils';

interface DisguiseStore {
  isEnabled: boolean | null;
  isUnlockedThisSession: boolean;
  calculatorState: CalculatorState;
  setEnabled: (enabled: boolean) => void;
  unlock: () => void;
  lock: () => void;
  setCalculatorState: (
    updater: CalculatorState | ((prev: CalculatorState) => CalculatorState),
  ) => void;
}

export const useDisguiseStore = create<DisguiseStore>((set) => ({
  isEnabled: false,
  isUnlockedThisSession: false,
  calculatorState: initialCalculatorState(),
  setEnabled: (isEnabled): void => set({ isEnabled }),
  unlock: (): void => set({ isUnlockedThisSession: true }),
  lock: (): void => set({ isUnlockedThisSession: false }),
  setCalculatorState: (updater): void =>
    set((s) => ({
      calculatorState: typeof updater === 'function' ? updater(s.calculatorState) : updater,
    })),
}));
