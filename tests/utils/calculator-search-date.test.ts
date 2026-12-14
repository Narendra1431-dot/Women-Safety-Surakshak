import { describe, expect, it } from 'vitest';
import {
  applyPercent,
  calculateResult,
  clearCalculator,
  initialCalculatorState,
  inputDecimal,
  inputDigit,
  inputOperation,
  toggleSign,
} from '@/utils/calculator.utils';
import {
  formatClockTime,
  formatCountdown,
  formatDuration,
  formatSecondsAsClock,
  formatTimestamp,
  toMillis,
} from '@/utils/date.utils';
import { getDistanceKm, getLocationUrl } from '@/utils/location.utils';
import { hashPin } from '@/utils/pin.utils';
import { matchesSearch } from '@/utils/search.utils';

describe('calculator.utils', () => {
  it('computes chained arithmetic and division by zero safely', () => {
    let calc = initialCalculatorState();
    calc = inputDigit(calc, '1');
    calc = inputDigit(calc, '2');
    calc = inputOperation(calc, '+');
    calc = inputDigit(calc, '8');
    calc = calculateResult(calc);
    expect(calc.display).toBe('20');

    calc = inputOperation(calc, '÷');
    calc = inputDigit(calc, '0');
    calc = calculateResult(calc);
    expect(calc.display).toBe('Error');

    calc = clearCalculator();
    calc = inputDigit(calc, '5');
    calc = inputDecimal(calc);
    calc = inputDigit(calc, '5');
    calc = toggleSign(calc);
    expect(calc.display).toBe('-5.5');

    calc = applyPercent(calc);
    expect(calc.display).toBe('-0.055');
  });
});

describe('search.utils', () => {
  const fields = ['Section 354D', 'Stalking online or offline', 'Digital Safety'];

  it('matches across multiple fields word-wise', () => {
    expect(matchesSearch('', fields)).toBe(true);
    expect(matchesSearch('digital safety', fields)).toBe(true);
    expect(matchesSearch('stalking digital', fields)).toBe(true);
    expect(matchesSearch('personal safety', fields)).toBe(false);
  });
});

describe('date, location & pin utils', () => {
  it('formats durations, countdowns, and timestamps', () => {
    expect(formatSecondsAsClock(95)).toBe('1:35');
    expect(formatCountdown(5400)).toBe('1:30:00');
    expect(formatDuration(90)).toBe('1h 30m');
    expect(formatClockTime(new Date(2026, 0, 1, 15, 5))).toBe('3:05 PM');
    expect(formatTimestamp(new Date(1_700_000_000_000), new Date(1_700_000_030_000))).toBe(
      'just now',
    );
    expect(toMillis({ seconds: 100 })).toBe(100_000);
  });

  it('builds canonical Google Maps URL and haversine distance', () => {
    expect(getLocationUrl(19.076, 72.8777)).toBe(
      'https://www.google.com/maps/place/19.076,72.8777',
    );
    expect(getDistanceKm(19.076, 72.8777, 19.076, 72.8777)).toBe(0);
  });

  it('hashes PIN consistently with SHA-256', async () => {
    const h1 = await hashPin('1234');
    const h2 = await hashPin('1234');
    const h3 = await hashPin('4321');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1.length).toBeGreaterThanOrEqual(8);
  });
});
