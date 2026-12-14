import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';

export type MotionState = 'walking' | 'running' | 'stationary' | 'unknown';

export interface MotionReading {
  state: MotionState;
  confidence: number;
  cadenceHz: number;
  rmsAccel: number;
  sensorAvailable: boolean;
  isVehicleLikely: boolean;
  timestamp: number;
}

export function classifyMotionSample(input: {
  rmsAccel: number;
  cadenceHz: number;
  gpsSpeedMps?: number | null;
  nowMs?: number;
}): MotionReading {
  const now = input.nowMs ?? Date.now();
  const { rmsAccel, cadenceHz, gpsSpeedMps } = input;

  // Vehicle filter: moving faster than typical walking/jogging (> 4.5 m/s ~ 16.2 km/h) without running cadence
  if (gpsSpeedMps !== undefined && gpsSpeedMps !== null && gpsSpeedMps > 4.5 && cadenceHz < 2.0) {
    return {
      state: 'unknown',
      confidence: 0.75,
      cadenceHz,
      rmsAccel,
      sensorAvailable: true,
      isVehicleLikely: true,
      timestamp: now,
    };
  }

  if (rmsAccel < 0.45 && cadenceHz < 0.5) {
    return {
      state: 'stationary',
      confidence: Math.min(0.95, 0.7 + (0.45 - rmsAccel) * 0.5),
      cadenceHz,
      rmsAccel,
      sensorAvailable: true,
      isVehicleLikely: false,
      timestamp: now,
    };
  }

  if (cadenceHz >= 2.5 || rmsAccel >= 3.2) {
    return {
      state: 'running',
      confidence: Math.min(0.95, 0.6 + Math.abs(cadenceHz - 2.5) * 0.15),
      cadenceHz,
      rmsAccel,
      sensorAvailable: true,
      isVehicleLikely: false,
      timestamp: now,
    };
  }

  if (cadenceHz >= 0.8 && rmsAccel >= 0.7) {
    return {
      state: 'walking',
      confidence: Math.min(0.95, 0.65 + cadenceHz * 0.12),
      cadenceHz,
      rmsAccel,
      sensorAvailable: true,
      isVehicleLikely: false,
      timestamp: now,
    };
  }

  return {
    state: 'stationary',
    confidence: 0.55,
    cadenceHz,
    rmsAccel,
    sensorAvailable: true,
    isVehicleLikely: false,
    timestamp: now,
  };
}

export async function startWalkingMonitor(
  onUpdate: (reading: MotionReading) => void,
): Promise<() => void> {
  if (isAndroidNativeApp()) {
    let stopped = false;
    const handle = await SurakshakNative.addListener('onMotionState', (snap) => {
      if (!stopped) onUpdate(snap);
    });
    const res = await SurakshakNative.startMotionDetection();
    if (!res.sensorAvailable) {
      onUpdate({
        state: 'unknown',
        confidence: 0,
        cadenceHz: 0,
        rmsAccel: 0,
        sensorAvailable: false,
        isVehicleLikely: false,
        timestamp: Date.now(),
      });
    }
    return () => {
      stopped = true;
      void handle.remove();
      void SurakshakNative.stopMotionDetection().catch(() => undefined);
    };
  }

  // Web fallback using DeviceMotionEvent if available
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') {
    onUpdate({
      state: 'unknown',
      confidence: 0,
      cadenceHz: 0,
      rmsAccel: 0,
      sensorAvailable: false,
      isVehicleLikely: false,
      timestamp: Date.now(),
    });
    return () => undefined;
  }

  const samples: Array<{ t: number; mag: number }> = [];
  let lastEmit = 0;

  const listener = (ev: DeviceMotionEvent): void => {
    const acc = ev.acceleration ?? ev.accelerationIncludingGravity;
    if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
    const now = Date.now();
    const rawMag = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
    const mag = ev.acceleration ? rawMag : Math.abs(rawMag - 9.81);
    samples.push({ t: now, mag });
    while (samples.length > 0 && now - samples[0]!.t > 2500) {
      samples.shift();
    }
    if (now - lastEmit >= 1000 && samples.length >= 4) {
      lastEmit = now;
      const rms = Math.sqrt(samples.reduce((s, p) => s + p.mag * p.mag, 0) / samples.length);
      let peaks = 0;
      for (let i = 1; i < samples.length - 1; i += 1) {
        if (samples[i]!.mag > 1.2 && samples[i]!.mag > samples[i - 1]!.mag && samples[i]!.mag > samples[i + 1]!.mag) {
          peaks += 1;
        }
      }
      onUpdate(classifyMotionSample({ rmsAccel: rms, cadenceHz: peaks / 2.5, nowMs: now }));
    }
  };

  window.addEventListener('devicemotion', listener);
  return () => {
    window.removeEventListener('devicemotion', listener);
  };
}
