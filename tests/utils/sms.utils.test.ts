import { describe, expect, it } from 'vitest';
import {
  buildCheckInMissedMessage,
  buildLiveLocationMessage,
  buildLowBatteryMessage,
  buildSOSMessage,
  buildSafeJourneyMessage,
  calculateSMSCharacterCount,
  interpolateSOSTemplate,
  isGsm7String,
} from '@/utils/sms.utils';

describe('sms.utils', () => {
  const locUrl = 'https://www.google.com/maps/place/19.076,72.8777';

  it('builds SOS messages in English, Hindi, and Marathi', () => {
    expect(buildSOSMessage('Ananya', locUrl, 'en')).toContain('EMERGENCY SOS from Ananya!');
    expect(buildSOSMessage('Ananya', locUrl, 'hi')).toContain('आपातकालीन SOS!');
    expect(buildSOSMessage('Ananya', locUrl, 'mr')).toContain('आणीबाणी SOS!');
  });

  it('interpolates custom SOS templates and appends location when omitted', () => {
    const custom = interpolateSOSTemplate('Help {name}, battery {battery} at {location}', {
      name: 'Riya',
      locationUrl: locUrl,
      battery: 0.42,
    });
    expect(custom).toBe(`Help Riya, battery 42% at ${locUrl}`);

    const appended = buildSOSMessage('Riya', locUrl, 'en', 'Urgent help for {name}', -1);
    expect(appended).toBe(`Urgent help for Riya\n${locUrl}`);
  });

  it('calculates GSM-7 vs UCS-2 SMS segment counts', () => {
    expect(isGsm7String('Hello Women Safety 112')).toBe(true);
    expect(isGsm7String('सुरक्षा SOS')).toBe(false);

    const gsm = calculateSMSCharacterCount('A'.repeat(160));
    expect(gsm.isUnicode).toBe(false);
    expect(gsm.segments).toBe(1);

    const gsmMulti = calculateSMSCharacterCount('A'.repeat(161));
    expect(gsmMulti.segments).toBe(2);

    const unicode = calculateSMSCharacterCount('सुरक्षा '.repeat(12));
    expect(unicode.isUnicode).toBe(true);
    expect(unicode.segments).toBeGreaterThan(1);
  });

  it('builds low-battery, safe-journey, live-location, and check-in missed alerts', () => {
    expect(buildLowBatteryMessage('Ananya', locUrl, 'en')).toContain('<20%');
    expect(buildSafeJourneyMessage('Ananya', 'Dadar', '9:30 PM', locUrl, 'en')).toContain(
      'Dadar',
    );
    expect(buildLiveLocationMessage('Ananya', locUrl, '10:00 PM', 'en')).toContain('10:00 PM');
    expect(buildCheckInMissedMessage('Ananya', locUrl, 'en')).toContain('Safe Check-In');
  });
});
