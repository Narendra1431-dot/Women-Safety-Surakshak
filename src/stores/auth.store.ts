import { create } from 'zustand';
import { STORAGE_KEYS } from '@/constants/storage';
import type { Language, User } from '@/types/user.types';
import { formatIndianPhone, validateIndianPhone } from '@/utils/phone.utils';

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
  updateProfile: (patch: {
    name?: string;
    phone?: string;
    city?: string;
    state?: string;
    language?: Language;
    profilePhotoDataUrl?: string;
  }) => { ok: boolean; error?: string };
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

export const useAuthStore = create<AuthStore>((set, get) => ({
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
  updateProfile: (patch) => {
    const current = get().womenSafetyUser;
    if (!current || current.isGuest) {
      return { ok: false, error: 'guest_cannot_edit' };
    }
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (name.length < 2 || name.length > 60) {
        return { ok: false, error: 'invalid_name' };
      }
      patch = { ...patch, name };
    }
    if (patch.phone !== undefined) {
      if (!validateIndianPhone(patch.phone)) {
        return { ok: false, error: 'invalid_phone' };
      }
      patch = { ...patch, phone: formatIndianPhone(patch.phone) };
    }
    if (patch.city !== undefined) {
      const city = patch.city.trim();
      if (city.length < 2 || city.length > 60) {
        return { ok: false, error: 'invalid_city' };
      }
      patch = { ...patch, city };
    }
    if (patch.state !== undefined) {
      const state = patch.state.trim();
      if (state.length < 2 || state.length > 60) {
        return { ok: false, error: 'invalid_state' };
      }
      patch = { ...patch, state };
    }
    if (patch.profilePhotoDataUrl !== undefined) {
      try {
        if (patch.profilePhotoDataUrl === '') {
          localStorage.removeItem(STORAGE_KEYS.PROFILE_PHOTO_DATA_URL);
        } else {
          localStorage.setItem(
            STORAGE_KEYS.PROFILE_PHOTO_DATA_URL,
            patch.profilePhotoDataUrl,
          );
        }
      } catch {
        // photo too large for storage — keep profile text edits, skip photo
      }
    }
    const updated: User = {
      ...current,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
      ...(patch.city !== undefined ? { city: patch.city } : {}),
      ...(patch.state !== undefined ? { state: patch.state } : {}),
      updatedAt: Date.now(),
    };
    // Reuse setWomenSafetyUser so the localStorage profile cache is refreshed.
    get().setWomenSafetyUser(updated);
    return { ok: true };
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
