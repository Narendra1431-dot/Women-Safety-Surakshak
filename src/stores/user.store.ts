import { create } from 'zustand';
import { STORAGE_KEYS } from '@/constants/storage';
import type { EmergencyContact, User } from '@/types/user.types';

interface UserStore {
  profile: User | null;
  emergencyContacts: EmergencyContact[];
  isLoadingProfile: boolean;
  setProfile: (profile: User | null) => void;
  setEmergencyContacts: (contacts: EmergencyContact[]) => void;
  addEmergencyContact: (contact: Omit<EmergencyContact, 'id' | 'isPredefined' | 'order'>) => void;
  updateEmergencyContact: (id: string, patch: Partial<EmergencyContact>) => void;
  setPrimaryContact: (id: string) => void;
  setSecondaryContact: (id: string) => void;
  removeEmergencyContact: (id: string) => void;
  setLoadingProfile: (loading: boolean) => void;
  reset: () => void;
}

const initialState = {
  profile: null,
  emergencyContacts: [] as EmergencyContact[],
  isLoadingProfile: false,
} as const;

function persistContacts(contacts: EmergencyContact[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.EMERGENCY_CONTACTS_CACHE, JSON.stringify(contacts));
  } catch {
    // ignore storage errors
  }
}

export const useUserStore = create<UserStore>((set, get) => ({
  ...initialState,
  emergencyContacts: [],
  setProfile: (profile): void => set({ profile }),
  setEmergencyContacts: (emergencyContacts): void => {
    persistContacts(emergencyContacts);
    set({ emergencyContacts });
  },
  addEmergencyContact: (contact): void => {
    const existing = get().emergencyContacts;
    const hasPrimary = existing.some((c) => !c.isPredefined && c.isPrimary);
    const shouldBePrimary = contact.isPrimary ?? !hasPrimary;
    const baseList = shouldBePrimary
      ? existing.map((c) => (c.isPredefined ? c : { ...c, isPrimary: false }))
      : existing;
    const next: EmergencyContact = {
      ...contact,
      id: `contact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      isPredefined: false,
      isPrimary: shouldBePrimary,
      smsEnabled: contact.smsEnabled ?? true,
      callEnabled: contact.callEnabled ?? true,
      verified: contact.verified ?? true,
      order: baseList.length + 7,
    };
    const updated = [...baseList, next];
    persistContacts(updated);
    set({ emergencyContacts: updated });
  },
  updateEmergencyContact: (id, patch): void => {
    const updated = get().emergencyContacts.map((c) => (c.id === id ? { ...c, ...patch } : c));
    persistContacts(updated);
    set({ emergencyContacts: updated });
  },
  setPrimaryContact: (id): void => {
    const updated = get().emergencyContacts.map((c) =>
      c.isPredefined ? c : { ...c, isPrimary: c.id === id, isSecondary: c.id === id ? false : c.isSecondary },
    );
    persistContacts(updated);
    set({ emergencyContacts: updated });
  },
  setSecondaryContact: (id): void => {
    const updated = get().emergencyContacts.map((c) =>
      c.isPredefined ? c : { ...c, isSecondary: c.id === id && !c.isPrimary },
    );
    persistContacts(updated);
    set({ emergencyContacts: updated });
  },
  removeEmergencyContact: (id): void => {
    const filtered = get().emergencyContacts.filter((c) => c.id !== id || c.isPredefined);
    const hasPrimary = filtered.some((c) => !c.isPredefined && c.isPrimary);
    let reassigned = false;
    const updated = hasPrimary
      ? filtered
      : filtered.map((c) => {
          if (!c.isPredefined && !reassigned) {
            reassigned = true;
            return { ...c, isPrimary: true };
          }
          return c;
        });
    persistContacts(updated);
    set({ emergencyContacts: updated });
  },
  setLoadingProfile: (isLoadingProfile): void => set({ isLoadingProfile }),
  reset: (): void => set({ ...initialState, emergencyContacts: [] }),
}));
