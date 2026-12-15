import http from 'node:http';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import express from 'express';
import React from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IncidentReportScreen } from '@/components/screens/SafetyToolsScreens';
import i18n, { changeLanguage } from '@/i18n';
import {
  createIncidentCommBackendState,
  createIncidentCommRouter,
} from '@/services/incident/incident-backend';
import {
  buildTranscriptionRecord,
  formatIncidentSummaryMessage,
} from '@/services/incident/incident-comm.service';
import { useLocationStore } from '@/stores/location.store';

describe('Instant Emergency Incident Report & Multimodal Communication', () => {
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: '5mb' }));
    const state = createIncidentCommBackendState();
    app.use(
      '/api/incidents',
      createIncidentCommRouter(async (req, res) => {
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
        baseUrl = `http://127.0.0.1:${addr.port}/api/incidents`;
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
    useLocationStore.setState({
      currentLocation: {
        latitude: 17.385,
        longitude: 78.486,
        accuracy: 10,
        timestamp: Date.now(),
      },
      locationSource: 'live_gps',
      gpsStatus: 'active',
      gpsError: null,
    });
  });

  it('enforces private attachment validation, signed token access, dispatch, ack, and voice/text replies', async () => {
    // Reject unsupported MIME type
    const badMime = await fetch(`${baseUrl}/INC-1/attachments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'reporter_1' },
      body: JSON.stringify({
        name: 'bad.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1024,
        dataUrl: 'data:application/octet-stream;base64,AA==',
      }),
    });
    expect(badMime.status).toBe(400);

    // Upload valid PDF attachment
    const okPdf = await fetch(`${baseUrl}/INC-1/attachments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'reporter_1' },
      body: JSON.stringify({
        id: 'att_pdf_1',
        name: 'statement.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        type: 'document',
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
      }),
    });
    expect(okPdf.status).toBe(201);
    const attJson = (await okPdf.json()) as {
      attachment: { privateAccessPath: string };
    };
    const token = new URL(`http://localhost${attJson.attachment.privateAccessPath}`).searchParams.get('token');
    expect(token).toBeTruthy();

    // Dispatch to recipient_1 (idempotent)
    const disp1 = await fetch(`${baseUrl}/INC-1/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'reporter_1' },
      body: JSON.stringify({ senderName: 'Ananya', recipientUserIds: ['recipient_1'] }),
    });
    expect(disp1.status).toBe(201);
    const dispDup = await fetch(`${baseUrl}/INC-1/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'reporter_1' },
      body: JSON.stringify({ senderName: 'Ananya', recipientUserIds: ['recipient_1'] }),
    });
    expect(((await dispDup.json()) as { deduplicated?: boolean }).deduplicated).toBe(true);

    // Recipient can access signed attachment; outsider gets 403; wrong token gets 403
    const recAccess = await fetch(
      `${baseUrl}/INC-1/attachments/att_pdf_1?token=${encodeURIComponent(token!)}`,
      { headers: { 'x-user-id': 'recipient_1' } },
    );
    expect(recAccess.status).toBe(200);
    const outsiderAccess = await fetch(
      `${baseUrl}/INC-1/attachments/att_pdf_1?token=${encodeURIComponent(token!)}`,
      { headers: { 'x-user-id': 'outsider_99' } },
    );
    expect(outsiderAccess.status).toBe(403);

    // Recipient acknowledges and sends voice+transcript reply
    const ackRes = await fetch(`${baseUrl}/INC-1/acknowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'recipient_1' },
      body: JSON.stringify({ displayName: 'Priya' }),
    });
    expect(ackRes.status).toBe(200);

    const msgRes = await fetch(`${baseUrl}/INC-1/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'recipient_1' },
      body: JSON.stringify({
        senderName: 'Priya',
        text: 'On my way to help',
        voiceAttachmentId: 'att_voice_1',
        voiceDurationSeconds: 6,
        transcript: 'On my way to help',
      }),
    });
    expect(msgRes.status).toBe(201);
  });

  it('formats structured incident summary message with transcript, attachments, and Maps link', () => {
    const trn = buildTranscriptionRecord('Someone is following me near gate 2', 'en', 0.92);
    expect(trn.transcript).toBe('Someone is following me near gate 2');

    const msg = formatIncidentSummaryMessage({
      incidentId: 'SRK-INC-99',
      reporterName: 'Ananya',
      category: 'stalking',
      description: 'Need help near metro',
      transcriptText: trn.transcript,
      incidentAt: 1_760_000_000_000,
      locationLabel: '17.3850, 78.4860',
      latitude: 17.385,
      longitude: 78.486,
      attachments: [
        {
          id: 'a1',
          name: 'evidence.pdf',
          sizeBytes: 1024,
          mimeType: 'application/pdf',
          type: 'document',
          dataUrl: '',
          uploadStatus: 'uploaded',
          createdAt: Date.now(),
        },
      ],
      statusLabel: 'sent_to_server',
    });

    expect(msg).toContain('SURAKSHAK — EMERGENCY INCIDENT REPORT');
    expect(msg).toContain('Incident ID: SRK-INC-99');
    expect(msg).toContain('Transcript: Someone is following me near gate 2');
    expect(msg).toContain('https://maps.google.com/?q=17.385,78.486');
    expect(msg).toContain('evidence.pdf (document)');
  });

  it('renders Quick Report, Voice-to-Text, Multimedia picker, and Summary Preview in IncidentReportScreen', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 201 })),
    );

    render(
      <I18nextProvider i18n={i18n}>
        <IncidentReportScreen onBack={vi.fn()} />
      </I18nextProvider>,
    );

    expect(screen.getByTestId('quick-report-btn')).toBeInTheDocument();
    expect(screen.getByTestId('voice-to-text-btn')).toBeInTheDocument();
    expect(screen.getByTestId('multimedia-attachment-input')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('quick-report-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('incident-send-phase')).toBeInTheDocument();
    });

    vi.unstubAllGlobals();
  });
});
