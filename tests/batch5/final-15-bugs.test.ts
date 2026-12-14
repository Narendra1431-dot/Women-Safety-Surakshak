import { beforeEach, describe, expect, it, vi } from 'vitest';
import enLocale from '@/i18n/locales/en.json';
import hiLocale from '@/i18n/locales/hi.json';
import mrLocale from '@/i18n/locales/mr.json';
import teLocale from '@/i18n/locales/te.json';
import {
  createFakeCallContext,
  generateNextCallerResponse,
  speakFakeCallLine,
} from '@/services/emergency/fakecall.conversation';
import { clearNearbyHelpCache, fetchRealNearbyHelpPlaces } from '@/services/location.service';
import { voiceNotificationService } from '@/services/notifications/voice-notification.service';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';
import { useRadarStore } from '@/stores/radar.store';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';
import {
  BleChunkReassembler,
  chunkBlePayload,
  parseBleEmergencyPayload,
} from '@/services/radar/ble-protocol';
import { validateEmergencyDialTarget } from '@/utils/phone.utils';
import { useSOSStore } from '@/stores/sos.store';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenKeys(v as Record<string, unknown>, key));
    } else {
      out[key] = String(v ?? '');
    }
  }
  return out;
}

describe('Final 15-Bug Integration Verification Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    sosAudioSuppressor.deactivate();
    clearNearbyHelpCache();
    useSOSStore.getState().reset();
    useSafetySettingsStore.getState().resetToDefaults();
    vi.restoreAllMocks();
  });

  it('Bug 03: sosAudioSuppressor blocks voice notifications and fake call speech during SOS', async () => {
    sosAudioSuppressor.activate('SRK-TEST-03');
    const voiceRes = voiceNotificationService.announce({
      dedupeKey: 'test_sos_suppression',
      category: 'emergency',
      priority: 'critical',
      text: 'Should be suppressed',
      bypassDedupe: true,
    });
    expect(voiceRes.queued).toBe(false);
    expect(voiceRes.reason).toBe('sos_audio_suppressed');

    const fcRes = await speakFakeCallLine('Hello', 'en', false);
    expect(fcRes.spoken).toBe(false);

    sosAudioSuppressor.deactivate();
  });

  it('Bug 04 & 08: Safety settings default to 10 km radius and 95% fake call ringtone volume', () => {
    const settings = useSafetySettingsStore.getState();
    expect(settings.nearbyHelpRadiusMeters).toBe(10000);
    expect(settings.fakeCallRingtoneVolume).toBe(0.95);
  });

  it('Bug 06: Fake Call conversation engine never repeats lines across 8 turns in all 4 languages', () => {
    const langs = ['en', 'te', 'hi', 'mr'] as const;
    const utterances = [
      null,
      'I am outside walking',
      'Yes I am scared someone is following',
      'I am taking an auto',
      'Near the main gate',
      'Yes please stay',
      'Almost home',
      'Okay',
    ];
    for (const lang of langs) {
      let ctx = createFakeCallContext('Ananya', lang);
      const seenLines = new Set<string>();
      for (const utt of utterances) {
        const res = generateNextCallerResponse(ctx, utt);
        expect(res.line).toBeTruthy();
        expect(seenLines.has(res.line!)).toBe(false);
        seenLines.add(res.line!);
        ctx = res.nextContext;
      }
    }
  });

  it('Bug 07, 08, 14: fetchRealNearbyHelpPlaces defaults to 10000m and recovers from HTTP 502/503 via Overpass', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Bad Gateway' }), {
          status: 502,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            elements: [
              {
                id: 101,
                type: 'node',
                lat: 17.4,
                lon: 78.5,
                tags: { amenity: 'police', name: 'Central Police Station' },
              },
              {
                id: 102,
                type: 'node',
                lat: 17.41,
                lon: 78.51,
                tags: { shop: 'supermarket', name: 'Fresh Mart Grocery' },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const places = await fetchRealNearbyHelpPlaces(17.385, 78.486);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('radius=10000');
    expect(places.length).toBe(2);
    expect(places.some((p) => p.category === 'police')).toBe(true);
    expect(places.some((p) => p.category === 'grocery')).toBe(true);
  });

  it('Bug 09 & 10: Radar store prevents duplicate emergency alert taps within 800ms when pending', () => {
    useRadarStore.setState({
      participants: [
        {
          participantId: 'WS-PEER01',
          signalRssi: -60,
          signalStrengthLabel: 'strong',
          approxMeters: 2,
          transport: 'ble',
          connectionStatus: 'connected',
          consentApproved: true,
          hopCount: 1,
          bearingDegrees: 45,
          lastSeenAt: Date.now(),
        },
      ],
    });
    const store = useRadarStore.getState();
    store.sendEmergencyAlert({
      senderName: 'Ananya',
      language: 'en',
      latitude: 17.385,
      longitude: 78.486,
      contacts: [],
    });
    const firstId = useRadarStore.getState().activeAlert?.alertId;
    expect(firstId).toBeTruthy();

    // Immediate second tap should be ignored by cooldown guard
    store.sendEmergencyAlert({
      senderName: 'Ananya',
      language: 'en',
      latitude: 17.385,
      longitude: 78.486,
      contacts: [],
    });
    expect(useRadarStore.getState().activeAlert?.alertId).toBe(firstId);
  });

  it('Bug 12: All 4 locales (en, te, hi, mr) have complete matching keys and Telugu home keys are translated', () => {
    const en = flattenKeys(enLocale as Record<string, unknown>);
    const te = flattenKeys(teLocale as Record<string, unknown>);
    const hi = flattenKeys(hiLocale as Record<string, unknown>);
    const mr = flattenKeys(mrLocale as Record<string, unknown>);

    const enKeys = Object.keys(en);
    for (const k of enKeys) {
      expect(te[k], `Missing key ${k} in te.json`).toBeDefined();
      expect(hi[k], `Missing key ${k} in hi.json`).toBeDefined();
      expect(mr[k], `Missing key ${k} in mr.json`).toBeDefined();
    }

    const untranslatedTeHome = enKeys.filter(
      (k) => k.startsWith('home.') && k !== 'home.sos' && te[k] === en[k],
    );
    expect(untranslatedTeHome).toEqual([]);
  });

  it('Bug 12: Preserves 11-digit configured number 90596612006 without silent truncation', () => {
    const res = validateEmergencyDialTarget('90596612006');
    expect(res.valid).toBe(true);
    expect(res.normalized).toBe('90596612006');
    expect(res.formatCategory).toBe('non_standard_configured');
    expect(res.warning).toContain('11 digits');
  });

  it('Bug 06: BLE emergency message chunks and reassembles with incidentId, GPS, accuracy, and timestamp', () => {
    const raw = JSON.stringify({
      type: 'SURAKSHAK_BLE_SOS',
      alertId: 'alert_123',
      incidentId: 'SRK-SOS-123',
      senderId: 'WS-TEST01',
      message: 'I am here. I need emergency help. Please contact me and help.',
      latitude: 17.385,
      longitude: 78.486,
      accuracy: 12.5,
      timestamp: 1700000000000,
    });
    const frames = chunkBlePayload(raw, 64);
    expect(frames.length).toBeGreaterThan(1);
    const reassembler = new BleChunkReassembler();
    let assembled: string | undefined;
    for (const frame of frames) {
      const out = reassembler.push(frame);
      if (out.complete) assembled = out.payload;
    }
    expect(assembled).toBeDefined();
    const parsed = parseBleEmergencyPayload(assembled!);
    expect(parsed?.message).toBe('I am here. I need emergency help. Please contact me and help.');
    expect(parsed?.incidentId).toBe('SRK-SOS-123');
    expect(parsed?.latitude).toBe(17.385);
    expect(parsed?.longitude).toBe(78.486);
    expect(parsed?.accuracy).toBe(12.5);
  });
});
