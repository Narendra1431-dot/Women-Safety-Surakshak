import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  collectSosTelemetryNonBlocking,
  getOrCreateInstallationId,
} from '@/services/sos/sos-telemetry';
import { useBatteryStore } from '@/stores/battery.store';
import { buildEnhancedSOSMessage } from '@/utils/sms.utils';

describe('Emergency SOS Enhancement — Telemetry, Formatting & Non-Blocking Rules', () => {
  beforeEach(() => {
    localStorage.clear();
    useBatteryStore.getState().disposeBatteryMonitor();
  });

  it('includes fresh GPS, Maps link, coordinates, accuracy, battery, charging, health, device, and privacy-safe ID in English', () => {
    const id = getOrCreateInstallationId();
    expect(id).toMatch(/^SRK-[A-Z0-9]{6,16}$/);
    expect(getOrCreateInstallationId()).toBe(id);

    const msg = buildEnhancedSOSMessage({
      name: 'Ananya',
      language: 'en',
      incidentId: 'SRK-SOS-1001',
      locationUrl: 'https://maps.google.com/?q=17.385044,78.486671',
      latitude: 17.385044,
      longitude: 78.486671,
      accuracyMeters: 12,
      locationTimestamp: 1_760_000_000_000,
      locationStatus: 'fresh',
      batteryPercent: 100,
      isCharging: true,
      batteryHealth: 'GOOD',
      deviceManufacturer: 'Xiaomi',
      deviceModel: 'Redmi Note 12',
      installationId: id,
    });

    expect(msg).toContain('SURAKSHAK EMERGENCY SOS');
    expect(msg).toContain('https://maps.google.com/?q=17.385044,78.486671');
    expect(msg).toContain('Latitude: 17.385044, Longitude: 78.486671');
    expect(msg).toContain('Location Status: Fresh GPS');
    expect(msg).toContain('GPS Accuracy: ±12m');
    expect(msg).toContain('Battery: 100%');
    expect(msg).toContain('Charging: Yes');
    expect(msg).toContain('Battery Health: Good');
    expect(msg).toContain('Device: Xiaomi Redmi Note 12');
    expect(msg).toContain(`Surakshak ID: ${id}`);
    expect(msg).toContain('Incident ID: SRK-SOS-1001');
  });

  it('labels last-known GPS accurately and handles 1% battery, not charging, and unavailable health', () => {
    const msg = buildEnhancedSOSMessage({
      name: 'Priya',
      language: 'en',
      incidentId: 'SRK-SOS-1002',
      locationUrl: 'https://maps.google.com/?q=17.400000,78.500000',
      latitude: 17.4,
      longitude: 78.5,
      locationStatus: 'last_known',
      batteryPercent: 1,
      isCharging: false,
      batteryHealth: 'UNAVAILABLE',
    });

    expect(msg).toContain('Location Status: Last Known');
    expect(msg).not.toContain('Fresh GPS');
    expect(msg).toContain('Battery: 1%');
    expect(msg).toContain('Charging: No');
    expect(msg).toContain('Battery Health: Unavailable');
  });

  it('handles GPS unavailable / permission denied and battery levels 50% and 18%', () => {
    const msg50 = buildEnhancedSOSMessage({
      name: 'Meera',
      language: 'en',
      incidentId: 'SRK-SOS-1003',
      locationStatus: 'unavailable',
      batteryPercent: 50,
      isCharging: false,
      batteryHealth: null,
    });
    expect(msg50).toContain('Location: Unavailable');
    expect(msg50).toContain('Coordinates: Unavailable');
    expect(msg50).toContain('Location Status: Unavailable');
    expect(msg50).toContain('Battery: 50%');
    expect(msg50).toContain('Battery Health: Unavailable');

    const msg18 = buildEnhancedSOSMessage({
      name: 'Meera',
      language: 'en',
      incidentId: 'SRK-SOS-1004',
      locationStatus: 'unavailable',
      batteryPercent: 18,
      isCharging: true,
      batteryHealth: 'OVERHEAT',
    });
    expect(msg18).toContain('Battery: 18%');
    expect(msg18).toContain('Battery Health: Overheat');
  });

  it('formats enhanced SOS message in Telugu, Hindi, and Marathi', () => {
    const teMsg = buildEnhancedSOSMessage({
      name: 'సీత',
      language: 'te',
      incidentId: 'SRK-TE-1',
      locationUrl: 'https://maps.google.com/?q=17.385,78.486',
      latitude: 17.385,
      longitude: 78.486,
      locationStatus: 'fresh',
      batteryPercent: 64,
      isCharging: false,
      batteryHealth: 'GOOD',
    });
    expect(teMsg).toContain('SURAKSHAK అత్యవసర SOS');
    expect(teMsg).toContain('స్థాన స్థితి: తాజా GPS');
    expect(teMsg).toContain('బ్యాటరీ: 64%');

    const hiMsg = buildEnhancedSOSMessage({
      name: 'सीता',
      language: 'hi',
      incidentId: 'SRK-HI-1',
      locationUrl: 'https://maps.google.com/?q=17.385,78.486',
      latitude: 17.385,
      longitude: 78.486,
      locationStatus: 'last_known',
      batteryPercent: 42,
      isCharging: true,
      batteryHealth: 'GOOD',
    });
    expect(hiMsg).toContain('SURAKSHAK आपातकालीन SOS');
    expect(hiMsg).toContain('स्थान स्थिति: अंतिम ज्ञात');
    expect(hiMsg).toContain('चार्जिंग: हाँ');

    const mrMsg = buildEnhancedSOSMessage({
      name: 'सीता',
      language: 'mr',
      incidentId: 'SRK-MR-1',
      locationStatus: 'unavailable',
      batteryPercent: 15,
      isCharging: false,
      batteryHealth: 'UNAVAILABLE',
    });
    expect(mrMsg).toContain('SURAKSHAK आणीबाणी SOS');
    expect(mrMsg).toContain('स्थान स्थिती: उपलब्ध नाही');
    expect(mrMsg).toContain('बॅटरी आरोग्य: उपलब्ध नाही');
  });

  it('collectSosTelemetryNonBlocking never blocks or throws when battery API hangs or fails', async () => {
    const originalGetBattery = (navigator as { getBattery?: unknown }).getBattery;
    (navigator as { getBattery?: () => Promise<never> }).getBattery = () =>
      new Promise<never>(() => {}); // hangs forever

    const start = Date.now();
    const snap = await collectSosTelemetryNonBlocking(40);
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(200);
    expect(snap.installationId).toMatch(/^SRK-/);
    expect(snap.batteryPercent).toBeNull();

    if (originalGetBattery === undefined) {
      delete (navigator as { getBattery?: unknown }).getBattery;
    } else {
      (navigator as { getBattery?: unknown }).getBattery = originalGetBattery;
    }
  });
});
