import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appendDiagnosticLog,
  clearDiagnosticLogs,
  diagnosticsService,
  loadDiagnosticLogs,
  sanitizeDiagnosticText,
} from '@/services/diagnostics/diagnostics.service';
import { useLocationStore } from '@/stores/location.store';

describe('Bug 9 — Diagnostics & Sanitized Logging', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDiagnosticLogs();
    useLocationStore.setState({
      currentLocation: null,
      gpsStatus: 'acquiring',
      gpsError: null,
    });
    vi.restoreAllMocks();
  });

  it('redacts tokens, API keys, phone numbers, emails, and coordinates from logs', () => {
    const raw =
      'Auth Bearer eyJhbGciOiJIUzI1NiJ9 failed for +919876543210 user@example.com at 17.385044, 78.486671 with AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz';
    const clean = sanitizeDiagnosticText(raw);

    expect(clean).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(clean).not.toContain('9876543210');
    expect(clean).not.toContain('user@example.com');
    expect(clean).not.toContain('17.385044');
    expect(clean).not.toContain('AIzaSy');
    expect(clean).toContain('[REDACTED]');
    expect(clean).toContain('[REDACTED_PHONE]');
    expect(clean).toContain('[REDACTED_EMAIL]');
    expect(clean).toContain('[REDACTED_COORDS]');
  });

  it('reports FAIL when location permission is denied and WARNING when GPS fix is stale', async () => {
    useLocationStore.setState({ gpsStatus: 'permission_denied', currentLocation: null });
    const denied = await diagnosticsService.runCheck('location');
    expect(denied.status).toBe('FAIL');
    expect(denied.errorDetails).toBe('permission_denied');

    useLocationStore.setState({
      gpsStatus: 'active',
      currentLocation: {
        latitude: 17.385,
        longitude: 78.486,
        accuracy: 15,
        timestamp: Date.now() - 5 * 60_000, // 5 min stale
      },
    });
    const stale = await diagnosticsService.runCheck('location');
    expect(stale.status).toBe('WARNING');
    expect(stale.explanation.toLowerCase()).toContain('stale');
  });

  it('distinguishes network connected from backend unreachable and unconfigured Firebase', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, status: 200 }),
    );
    const unconfigured = await diagnosticsService.runCheck('internet', {
      firebaseConfigured: false,
    });
    expect(unconfigured.status).toBe('WARNING');
    expect(unconfigured.explanation).toContain('NOT CONFIGURED');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    );
    const unreachable = await diagnosticsService.runCheck('internet', {
      firebaseConfigured: true,
    });
    expect(unreachable.status).toBe('WARNING');
    expect(unreachable.errorDetails).toBe('backend_unreachable');
  });

  it('caps diagnostic logs to 100 entries and builds a sanitized export report', async () => {
    for (let i = 0; i < 105; i++) {
      appendDiagnosticLog({
        featureName: 'Test',
        category: 'device',
        message: `Entry ${i}`,
        severity: 'info',
      });
    }
    expect(loadDiagnosticLogs()).toHaveLength(100);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
    const report = await diagnosticsService.runAll({ firebaseConfigured: false });
    expect(report.items.length).toBe(8);
    const exported = diagnosticsService.buildExportReportText(report);
    expect(exported).toContain('checks');
    expect(exported).toContain('deviceInfo');
  });
});
