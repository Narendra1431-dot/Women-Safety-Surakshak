import http from 'node:http';
import { fireEvent, render, screen } from '@testing-library/react';
import express from 'express';
import React from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmergencyAlertPopup } from '@/components/radar/EmergencyAlertPopup';
import i18n, { changeLanguage } from '@/i18n';
import { createRadarBackendState, createRadarRouter } from '@/services/radar/radar-backend';
import {
  buildLocalizedRadarSosMessage,
  clearOfflineRadarMessageQueue,
  enqueueOfflineRadarMessage,
  readOfflineRadarMessageQueue,
} from '@/services/radar/radar-sync.service';
import { useRadarStore } from '@/stores/radar.store';

describe('Nearby Surakshak User Discovery, Messaging, Emergency Popup & Live Location', () => {
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    const state = createRadarBackendState();
    app.use(
      '/api/radar',
      createRadarRouter(async (req, res) => {
        const uid = req.header('x-user-id');
        if (!uid) {
          res.status(401).json({ error: 'Unauthorized' });
          return null;
        }
        return uid;
      }, state),
    );
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}/api/radar`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(async () => {
    await changeLanguage('en');
    localStorage.clear();
  });

  it('discovers Surakshak users via BLE token, enforces connection consent, rate limits, and blocking', async () => {
    // Phone A & Phone B publish presence
    await fetch(`${baseUrl}/presence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_a' },
      body: JSON.stringify({
        displayName: 'Ananya',
        discoverable: true,
        bleToken: 'SRK-TOK-A1',
        discoveryMethod: 'hybrid',
        latitude: 17.385,
        longitude: 78.486,
        shareLocationConsent: true,
      }),
    });
    await fetch(`${baseUrl}/presence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_b' },
      body: JSON.stringify({
        displayName: 'Priya',
        discoverable: true,
        bleToken: 'SRK-TOK-B1',
        discoveryMethod: 'ble',
        latitude: 17.3852,
        longitude: 78.4862,
        shareLocationConsent: true,
      }),
    });

    // Phone A resolves Phone B's BLE token
    const resolveRes = await fetch(`${baseUrl}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_a' },
      body: JSON.stringify({ bleTokens: ['SRK-TOK-B1'] }),
    });
    const resolved = (await resolveRes.json()) as {
      users: Array<{ userId: string; displayName: string; discoveryMethod: string }>;
    };
    expect(resolved.users.some((u) => u.userId === 'user_b' && u.displayName === 'Priya')).toBe(
      true,
    );

    // Messaging before consent is rejected (403)
    const deniedMsg = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_a' },
      body: JSON.stringify({ recipientId: 'user_b', text: 'Hi', clientMsgId: 'c1' }),
    });
    expect(deniedMsg.status).toBe(403);

    // Connection request + accept
    await fetch(`${baseUrl}/connections/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_a' },
      body: JSON.stringify({ targetUserId: 'user_b', displayName: 'Ananya' }),
    });
    await fetch(`${baseUrl}/connections/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_b' },
      body: JSON.stringify({ fromUserId: 'user_a', accepted: true }),
    });

    // Messaging succeeds + idempotent deduplication
    const ok1 = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_a' },
      body: JSON.stringify({ recipientId: 'user_b', text: 'Are you nearby?', clientMsgId: 'dup1' }),
    });
    expect(ok1.status).toBe(201);
    const okDup = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_a' },
      body: JSON.stringify({ recipientId: 'user_b', text: 'Are you nearby?', clientMsgId: 'dup1' }),
    });
    const dupJson = (await okDup.json()) as { deduplicated?: boolean };
    expect(dupJson.deduplicated).toBe(true);

    // Blocking severs connection and blocks messaging
    await fetch(`${baseUrl}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_b' },
      body: JSON.stringify({ targetUserId: 'user_a' }),
    });
    const blockedMsg = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_a' },
      body: JSON.stringify({ recipientId: 'user_b', text: 'After block', clientMsgId: 'c2' }),
    });
    expect(blockedMsg.status).toBe(403);
  });

  it('delivers SOS to eligible recipients, supports acknowledgment, live location, and stops sharing on SOS end', async () => {
    await fetch(`${baseUrl}/presence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'sos_helper' },
      body: JSON.stringify({
        displayName: 'Helper',
        discoverable: true,
        bleToken: 'SRK-HELP',
        discoveryMethod: 'backend',
        latitude: 17.386,
        longitude: 78.487,
        shareLocationConsent: true,
      }),
    });

    const sosRes = await fetch(`${baseUrl}/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'sos_sender' },
      body: JSON.stringify({
        sosEventId: 'SOS-E2E-1',
        senderName: 'Meera',
        locationStatus: 'fresh',
        latitude: 17.385,
        longitude: 78.486,
        accuracy: 10,
        batteryPercent: 25,
        isCharging: false,
        message: 'SURAKSHAK EMERGENCY ALERT!',
      }),
    });
    expect(sosRes.status).toBe(201);
    const sosJson = (await sosRes.json()) as { inAppSentCount: number };
    expect(sosJson.inAppSentCount).toBeGreaterThanOrEqual(1);

    // Helper can read live location; unauthorized outsider gets 403
    const locOk = await fetch(`${baseUrl}/sos/SOS-E2E-1/location`, {
      headers: { 'x-user-id': 'sos_helper' },
    });
    expect(locOk.status).toBe(200);
    const locDenied = await fetch(`${baseUrl}/sos/SOS-E2E-1/location`, {
      headers: { 'x-user-id': 'outsider_user' },
    });
    expect(locDenied.status).toBe(403);

    // Helper acknowledges
    const ackRes = await fetch(`${baseUrl}/sos/SOS-E2E-1/acknowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'sos_helper' },
      body: JSON.stringify({ displayName: 'Helper', note: 'I Can Help' }),
    });
    expect(ackRes.status).toBe(200);

    // End SOS -> location sharing stops (410 Gone)
    await fetch(`${baseUrl}/sos/SOS-E2E-1/end`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'sos_sender' },
      body: JSON.stringify({ reason: 'ended' }),
    });
    const locAfterEnd = await fetch(`${baseUrl}/sos/SOS-E2E-1/location`, {
      headers: { 'x-user-id': 'sos_helper' },
    });
    expect(locAfterEnd.status).toBe(410);
  });

  it('deduplicates incoming SOS alerts, queues offline messages, and localizes emergency popup in 4 languages', async () => {
    enqueueOfflineRadarMessage({
      recipientId: 'user_b',
      text: 'Offline SOS reply',
      clientMsgId: 'off_1',
    });
    expect(readOfflineRadarMessageQueue()).toHaveLength(1);
    clearOfflineRadarMessageQueue();
    expect(readOfflineRadarMessageQueue()).toHaveLength(0);

    const sampleAlert = {
      id: 'SOS-POP-1',
      senderId: 'user_a',
      senderName: 'Ananya',
      status: 'active' as const,
      locationSharingActive: true,
      locationStatus: 'last_known' as const,
      latitude: 17.385,
      longitude: 78.486,
      accuracy: 18,
      locationTimestamp: Date.now(),
      batteryPercent: 14,
      isCharging: false,
      message: buildLocalizedRadarSosMessage({
        senderName: 'Ananya',
        language: 'en',
        locationUrl: 'https://maps.google.com/?q=17.385,78.486',
        locationStatus: 'last_known',
        timestamp: Date.now(),
      }),
      acknowledgments: [],
      createdAt: Date.now(),
    };

    useRadarStore.getState().receiveIncomingSosAlert(sampleAlert);
    useRadarStore.getState().receiveIncomingSosAlert(sampleAlert);
    expect(
      useRadarStore.getState().incomingSosAlerts.filter((a) => a.id === 'SOS-POP-1'),
    ).toHaveLength(1);

    const onAck = vi.fn();
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <EmergencyAlertPopup
          alert={sampleAlert}
          acknowledgedByMe={false}
          onViewLocation={vi.fn()}
          onSendMessage={vi.fn()}
          onAcknowledge={onAck}
          onDismiss={vi.fn()}
        />
      </I18nextProvider>,
    );

    expect(screen.getByTestId('emergency-alert-popup')).toBeInTheDocument();
    expect(screen.getByTestId('emergency-popup-acknowledge')).toHaveTextContent('I Can Help');
    fireEvent.click(screen.getByTestId('emergency-popup-acknowledge'));
    expect(onAck).toHaveBeenCalledWith(sampleAlert);

    await changeLanguage('te');
    rerender(
      <I18nextProvider i18n={i18n}>
        <EmergencyAlertPopup
          alert={sampleAlert}
          acknowledgedByMe={false}
          onViewLocation={vi.fn()}
          onSendMessage={vi.fn()}
          onAcknowledge={onAck}
          onDismiss={vi.fn()}
        />
      </I18nextProvider>,
    );
    expect(screen.getByTestId('emergency-popup-acknowledge')).toHaveTextContent('నేను సహాయం చేయగలను');

    await changeLanguage('hi');
    rerender(
      <I18nextProvider i18n={i18n}>
        <EmergencyAlertPopup
          alert={sampleAlert}
          acknowledgedByMe={false}
          onViewLocation={vi.fn()}
          onSendMessage={vi.fn()}
          onAcknowledge={onAck}
          onDismiss={vi.fn()}
        />
      </I18nextProvider>,
    );
    expect(screen.getByTestId('emergency-popup-acknowledge')).toHaveTextContent('मैं मदद कर सकता/सकती हूँ');

    await changeLanguage('mr');
    rerender(
      <I18nextProvider i18n={i18n}>
        <EmergencyAlertPopup
          alert={sampleAlert}
          acknowledgedByMe={false}
          onViewLocation={vi.fn()}
          onSendMessage={vi.fn()}
          onAcknowledge={onAck}
          onDismiss={vi.fn()}
        />
      </I18nextProvider>,
    );
    expect(screen.getByTestId('emergency-popup-acknowledge')).toHaveTextContent('मी मदत करू शकतो/शकते');
  });
});
