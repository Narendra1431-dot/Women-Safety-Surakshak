import { describe, expect, it } from 'vitest';
import {
  formatIndianPhone,
  getDialTarget,
  isEmergencyShortcode,
  maskPhone,
  sanitizePhoneInput,
  validateIndianPhone,
} from '@/utils/phone.utils';

describe('formatIndianPhone', () => {
  it('prefixes a bare 10-digit number with +91', () => {
    expect(formatIndianPhone('9876543210')).toBe('+919876543210');
  });

  it('strips spaces, dashes and parentheses', () => {
    expect(formatIndianPhone('(987) 654-3210')).toBe('+919876543210');
  });

  it('does not double up an existing 91 country code', () => {
    expect(formatIndianPhone('+91 98765 43210')).toBe('+919876543210');
  });

  it('drops a leading trunk zero', () => {
    expect(formatIndianPhone('09876543210')).toBe('+919876543210');
  });
});

describe('sanitizePhoneInput', () => {
  it('strips non-numeric characters from clipboard paste', () => {
    expect(sanitizePhoneInput('9876543210abc')).toBe('9876543210');
    expect(sanitizePhoneInput('9876543210🔥')).toBe('9876543210');
    expect(sanitizePhoneInput('+91 (987) 654-3210')).toBe('+919876543210');
  });

  it('preserves leading plus for international inputs', () => {
    expect(sanitizePhoneInput('+919876543210')).toBe('+919876543210');
  });
});

describe('isEmergencyShortcode', () => {
  it.each(['112', '100', '108', '1091', '1098'])('identifies %s as a shortcode', (code) => {
    expect(isEmergencyShortcode(code)).toBe(true);
  });

  it.each(['9876543210', '12', '123456'])('rejects non-shortcode %s', (phone) => {
    expect(isEmergencyShortcode(phone)).toBe(false);
  });
});

describe('validateIndianPhone', () => {
  it.each(['6000000001', '7123456789', '8123456789', '9876543210'])(
    'accepts %s (valid leading digit)',
    (phone) => {
      expect(validateIndianPhone(phone)).toBe(true);
    },
  );

  it.each(['5876543210', '1234567890', '0876543210'])(
    'rejects %s (invalid leading digit)',
    (phone) => {
      expect(validateIndianPhone(phone)).toBe(false);
    },
  );

  it.each(['9999999999', '8888888888', '7777777777', '6666666666'])(
    'rejects %s (repeated single-digit dummy numbers)',
    (phone) => {
      expect(validateIndianPhone(phone)).toBe(false);
    },
  );

  it.each(['9876543210abc', '9876543210🔥', 'phone:9876543210'])(
    'rejects %s (contains alphabetic or emoji characters)',
    (phone) => {
      expect(validateIndianPhone(phone)).toBe(false);
    },
  );
});

describe('maskPhone & getDialTarget', () => {
  it('masks all but the last 4 digits', () => {
    expect(maskPhone('+919876543210')).toBe('+91XXXXXX3210');
  });

  it('keeps shortcodes unprefixed when dialling', () => {
    expect(getDialTarget('112')).toBe('112');
    expect(getDialTarget('9876543210')).toBe('+919876543210');
  });
});
