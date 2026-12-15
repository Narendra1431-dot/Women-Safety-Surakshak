import { create } from 'zustand';
import {
  isAndroidNativeApp,
  type NativeBatteryHealth,
  SurakshakNative,
} from '@/services/android/surakshak-native';
import {
  type BatteryProfile,
  type BatteryResourcePolicy,
  evaluateBatteryProfile,
  getResourcePolicy,
  sanitizeBatteryPercent,
} from '@/services/battery/battery-policy';

interface BatteryManagerLike {
  level: number;
  charging: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface BatteryStoreState {
  levelPercent: number | null;
  isCharging: boolean;
  isPowerSaveMode: boolean;
  batteryHealth: NativeBatteryHealth | null;
  temperatureCelsius: number | null;
  deviceManufacturer: string | null;
  deviceModel: string | null;
  sosActive: boolean;
  profile: BatteryProfile;
  policy: BatteryResourcePolicy;
  supported: boolean;
  initialized: boolean;
  lastTransitionAt: number;

  initializeBatteryMonitor: () => Promise<void>;
  applyBatteryUpdate: (partial: {
    levelPercent?: number | null;
    isCharging?: boolean;
    isPowerSaveMode?: boolean;
    batteryHealth?: NativeBatteryHealth | null;
    temperatureCelsius?: number | null;
    deviceManufacturer?: string | null;
    deviceModel?: string | null;
    sosActive?: boolean;
    supported?: boolean;
  }) => void;
  setSosActive: (active: boolean) => void;
  disposeBatteryMonitor: () => void;
}

let nativeBatteryHandle: { remove: () => Promise<void> } | null = null;
let webBatteryRef: BatteryManagerLike | null = null;
let webBatteryListener: (() => void) | null = null;

export const useBatteryStore = create<BatteryStoreState>((set, get) => ({
  levelPercent: null,
  isCharging: false,
  isPowerSaveMode: false,
  batteryHealth: null,
  temperatureCelsius: null,
  deviceManufacturer: null,
  deviceModel: null,
  sosActive: false,
  profile: 'normal',
  policy: getResourcePolicy('normal'),
  supported: false,
  initialized: false,
  lastTransitionAt: 0,

  applyBatteryUpdate: (partial) => {
    const state = get();
    const nextLevel =
      partial.levelPercent !== undefined
        ? sanitizeBatteryPercent(partial.levelPercent)
        : state.levelPercent;
    const nextCharging = partial.isCharging ?? state.isCharging;
    const nextPowerSave = partial.isPowerSaveMode ?? state.isPowerSaveMode;
    const nextHealth =
      partial.batteryHealth !== undefined ? partial.batteryHealth : state.batteryHealth;
    const nextTemp =
      partial.temperatureCelsius !== undefined
        ? partial.temperatureCelsius
        : state.temperatureCelsius;
    const nextManufacturer =
      partial.deviceManufacturer !== undefined
        ? partial.deviceManufacturer
        : state.deviceManufacturer;
    const nextModel =
      partial.deviceModel !== undefined ? partial.deviceModel : state.deviceModel;
    const nextSos = partial.sosActive ?? state.sosActive;
    const nextSupported = partial.supported ?? state.supported;

    const nextProfile = evaluateBatteryProfile(
      {
        levelPercent: nextLevel,
        isCharging: nextCharging,
        isPowerSaveMode: nextPowerSave,
        sosActive: nextSos,
      },
      state.profile,
    );

    // Suppress duplicate updates when nothing meaningful changed
    if (
      state.initialized &&
      nextLevel === state.levelPercent &&
      nextCharging === state.isCharging &&
      nextPowerSave === state.isPowerSaveMode &&
      nextHealth === state.batteryHealth &&
      nextTemp === state.temperatureCelsius &&
      nextSos === state.sosActive &&
      nextProfile === state.profile &&
      nextSupported === state.supported
    ) {
      return;
    }

    set({
      levelPercent: nextLevel,
      isCharging: nextCharging,
      isPowerSaveMode: nextPowerSave,
      batteryHealth: nextHealth,
      temperatureCelsius: nextTemp,
      deviceManufacturer: nextManufacturer,
      deviceModel: nextModel,
      sosActive: nextSos,
      supported: nextSupported,
      profile: nextProfile,
      policy: getResourcePolicy(nextProfile),
      initialized: true,
      lastTransitionAt: nextProfile !== state.profile ? Date.now() : state.lastTransitionAt,
    });
  },

  setSosActive: (active) => {
    get().applyBatteryUpdate({ sosActive: active });
  },

  initializeBatteryMonitor: async () => {
    if (get().initialized) return;

    if (isAndroidNativeApp()) {
      try {
        if (!nativeBatteryHandle) {
          nativeBatteryHandle = await SurakshakNative.addListener('onBatteryStateChanged', (ev) => {
            get().applyBatteryUpdate({
              levelPercent: ev.levelPercent,
              isCharging: ev.isCharging,
              isPowerSaveMode: ev.isPowerSaveMode,
              batteryHealth: ev.batteryHealth ?? null,
              temperatureCelsius: ev.temperatureCelsius ?? null,
              deviceManufacturer: ev.deviceManufacturer ?? null,
              deviceModel: ev.deviceModel ?? null,
              supported: true,
            });
          });
        }
        const initial = await SurakshakNative.getBatteryStatus();
        get().applyBatteryUpdate({
          levelPercent: initial.levelPercent,
          isCharging: initial.isCharging,
          isPowerSaveMode: initial.isPowerSaveMode,
          batteryHealth: initial.batteryHealth ?? null,
          temperatureCelsius: initial.temperatureCelsius ?? null,
          deviceManufacturer: initial.deviceManufacturer ?? null,
          deviceModel: initial.deviceModel ?? null,
          supported: initial.supported,
        });
        return;
      } catch {
        // fall through to safe initialized state
      }
    }

    if (typeof navigator !== 'undefined') {
      const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
      if (typeof nav.getBattery === 'function') {
        try {
          const bm = await nav.getBattery();
          webBatteryRef = bm;
          const syncFromWeb = (): void => {
            get().applyBatteryUpdate({
              levelPercent: Math.round(bm.level * 100),
              isCharging: bm.charging,
              supported: true,
            });
          };
          webBatteryListener = syncFromWeb;
          bm.addEventListener?.('levelchange', syncFromWeb);
          bm.addEventListener?.('chargingchange', syncFromWeb);
          syncFromWeb();
          return;
        } catch {
          // ignore unsupported browser battery API
        }
      }
    }

    get().applyBatteryUpdate({ supported: false });
  },

  disposeBatteryMonitor: () => {
    if (nativeBatteryHandle) {
      void nativeBatteryHandle.remove().catch(() => undefined);
      nativeBatteryHandle = null;
    }
    if (webBatteryRef && webBatteryListener) {
      webBatteryRef.removeEventListener?.('levelchange', webBatteryListener);
      webBatteryRef.removeEventListener?.('chargingchange', webBatteryListener);
    }
    webBatteryRef = null;
    webBatteryListener = null;
    set({ initialized: false });
  },
}));
