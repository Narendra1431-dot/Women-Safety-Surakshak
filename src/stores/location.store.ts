import { create } from 'zustand';
import type {
  GpsStatus,
  LiveTrackingProfile,
  LocationData,
  LocationSource,
  UnsafeArea,
} from '@/types/location.types';

interface LocationStore {
  currentLocation: LocationData | null;
  locationSource: LocationSource;
  gpsStatus: GpsStatus;
  gpsError: string | null;
  locationPermissionGranted: boolean;
  isLiveLocationActive: boolean;
  liveLocationSessionId: string | null;
  liveLocationExpiresAt: number | null;
  liveLocationShareUrl: string | null;
  liveTrackingProfile: LiveTrackingProfile | null;
  liveBatteryLevel: number | null;
  isSafeJourneyActive: boolean;
  safeJourneySessionId: string | null;
  safeJourneyDestination: string | null;
  safeJourneyDeadline: number | null;
  safeJourneyRevision: number;
  cachedUnsafeAreas: UnsafeArea[];
  isNearbyHelpRequested: boolean;
  setCurrentLocation: (location: LocationData | null, source?: LocationSource) => void;
  setGpsStatus: (status: GpsStatus, error?: string | null) => void;
  setLocationPermission: (granted: boolean) => void;
  setLiveLocationActive: (
    active: boolean,
    sessionId?: string,
    expiresAt?: number,
    shareUrl?: string,
  ) => void;
  setLiveTrackingStatus: (profile: LiveTrackingProfile, batteryLevel: number | null) => void;
  setSafeJourneyActive: (
    active: boolean,
    sessionId?: string,
    destination?: string,
    deadline?: number,
  ) => void;
  bumpSafeJourneyRevision: () => void;
  setCachedUnsafeAreas: (areas: UnsafeArea[]) => void;
  requestNearbyHelp: () => void;
  clearNearbyHelpRequest: () => void;
  reset: () => void;
}

const initialState = {
  currentLocation: null as LocationData | null,
  locationSource: null as LocationSource,
  gpsStatus: 'acquiring' as GpsStatus,
  gpsError: null as string | null,
  locationPermissionGranted: false,
  isLiveLocationActive: false,
  liveLocationSessionId: null as string | null,
  liveLocationExpiresAt: null as number | null,
  liveLocationShareUrl: null as string | null,
  liveTrackingProfile: null as LiveTrackingProfile | null,
  liveBatteryLevel: null as number | null,
  isSafeJourneyActive: false,
  safeJourneySessionId: null as string | null,
  safeJourneyDestination: null as string | null,
  safeJourneyDeadline: null as number | null,
  safeJourneyRevision: 0,
  cachedUnsafeAreas: [] as UnsafeArea[],
  isNearbyHelpRequested: false,
};

export const useLocationStore = create<LocationStore>((set) => ({
  ...initialState,
  setCurrentLocation: (currentLocation, source = 'live_gps'): void =>
    set({
      currentLocation,
      locationSource: currentLocation ? source : null,
      gpsStatus: currentLocation ? (source === 'last_known' ? 'last_known' : 'active') : 'unavailable',
      gpsError: null,
      ...(currentLocation ? { locationPermissionGranted: true } : {}),
    }),
  setGpsStatus: (gpsStatus, gpsError = null): void =>
    set({
      gpsStatus,
      gpsError,
      ...(gpsStatus === 'permission_denied' ? { locationPermissionGranted: false } : {}),
    }),
  setLocationPermission: (locationPermissionGranted): void => set({ locationPermissionGranted }),
  setLiveLocationActive: (active, sessionId, expiresAt, shareUrl): void =>
    set({
      isLiveLocationActive: active,
      liveLocationSessionId: active ? (sessionId ?? null) : null,
      liveLocationExpiresAt: active ? (expiresAt ?? null) : null,
      liveLocationShareUrl: active ? (shareUrl ?? null) : null,
      ...(active ? {} : { liveTrackingProfile: null, liveBatteryLevel: null }),
    }),
  setLiveTrackingStatus: (liveTrackingProfile, liveBatteryLevel): void =>
    set({ liveTrackingProfile, liveBatteryLevel }),
  setSafeJourneyActive: (active, sessionId, destination, deadline): void =>
    set({
      isSafeJourneyActive: active,
      safeJourneySessionId: active ? (sessionId ?? null) : null,
      safeJourneyDestination: active ? (destination ?? null) : null,
      safeJourneyDeadline: active ? (deadline ?? null) : null,
    }),
  bumpSafeJourneyRevision: (): void =>
    set((state) => ({ safeJourneyRevision: state.safeJourneyRevision + 1 })),
  setCachedUnsafeAreas: (cachedUnsafeAreas): void => set({ cachedUnsafeAreas }),
  requestNearbyHelp: (): void => set({ isNearbyHelpRequested: true }),
  clearNearbyHelpRequest: (): void => set({ isNearbyHelpRequested: false }),
  reset: (): void => set({ ...initialState, cachedUnsafeAreas: [] }),
}));
