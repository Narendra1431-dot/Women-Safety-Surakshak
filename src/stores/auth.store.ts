import { create } from 'zustand';
import { STORAGE_KEYS } from '@/constants/storage';
import type { Language, User } from '@/types/user.types';

export interface AuthUserCredential {
  uid: string;
  phoneNumber: string | null;
}

interface AuthStore {
  user: AuthUserCredential | null;
  womenSafetyUser: User | null;
  isLoading: boolean;
  isGuest: boolean;
  isGuestSigningIn: boolean;
  isInitialized: boolean;
  setUser: (user: AuthUserCredential | null) => void;
  setWomenSafetyUser: (user: User | null) => void;
  setGuest: (isGuest: boolean) => void;
  setGuestSigningIn: (isGuestSigningIn: boolean) => void;
  setLoading: (loading: boolean) => void;
  setInitialized: (initialized: boolean) => void;
  signInDemoUser: (name: string, phone: string, city: string, language?: Language) => void;
  signInAsGuest: () => void;
  signOut: () => void;
  reset: () => void;
}

const initialState = {
  user: null,
  womenSafetyUser: null,
  isLoading: false,
  isGuest: false,
  isGuestSigningIn: false,
  isInitialized: false,
} as const;

export function createDefaultUser(
  name = 'Ananya Sharma',
  phone = '+919876543210',
  city = 'Mumbai',
  language: Language = 'en',
): User {
  const now = Date.now();
  return {
    userId: 'usr_womensafety_local',
    name,
    phone,
    profilePhotoUrl: '',
    city,
    state: 'Maharashtra',
    language,
    isGuest: false,
    createdAt: now,
    updatedAt: now,
  };
}

export const useAuthStore = create<AuthStore>((set) => ({
  ...initialState,
  setUser: (user): void => set({ user }),
  setWomenSafetyUser: (womenSafetyUser): void => {
    try {
      if (womenSafetyUser) {
        localStorage.setItem(STORAGE_KEYS.USER_PROFILE_CACHE, JSON.stringify(womenSafetyUser));
      } else {
        localStorage.removeItem(STORAGE_KEYS.USER_PROFILE_CACHE);
      }
    } catch {
      // ignore storage errors
    }
    set({ womenSafetyUser });
  },
  setGuest: (isGuest): void => set({ isGuest }),
  setGuestSigningIn: (isGuestSigningIn): void => set({ isGuestSigningIn }),
  setLoading: (isLoading): void => set({ isLoading }),
  setInitialized: (isInitialized): void => set({ isInitialized }),
  signInDemoUser: (name, phone, city, language = 'en'): void => {
    const profile = createDefaultUser(name, phone, city, language);
    try {
      localStorage.setItem(STORAGE_KEYS.USER_PROFILE_CACHE, JSON.stringify(profile));
      localStorage.setItem(STORAGE_KEYS.ONBOARDING_COMPLETE, 'true');
    } catch {
      // ignore
    }
    set({
      user: { uid: profile.userId, phoneNumber: profile.phone },
      womenSafetyUser: profile,
      isGuest: false,
      isGuestSigningIn: false,
      isInitialized: true,
    });
  },
  signInAsGuest: (): void => {
    set({
      user: null,
      womenSafetyUser: null,
      isGuest: true,
      isGuestSigningIn: false,
      isInitialized: true,
    });
  },
  signOut: (): void => {
    try {
      localStorage.removeItem(STORAGE_KEYS.USER_PROFILE_CACHE);
    } catch {
      // ignore
    }
    set({ ...initialState, isInitialized: true });
  },
  reset: (): void => set({ ...initialState }),
}));
