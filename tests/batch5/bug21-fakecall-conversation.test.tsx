import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IncomingCallOverlay } from '@/components/features/emergency/FakeCallOverlays';
import {
  createFakeCallContext,
  generateNextCallerResponse,
  requestOnlineFakeCallReply,
} from '@/services/emergency/fakecall.conversation';
import { changeLanguage } from '@/i18n';
import { sirenService } from '@/services/siren.service';

describe('BUG 21 — Fake Call Non-Repetitive Contextual Conversation', () => {
  beforeEach(() => {
    localStorage.clear();
    sirenService.stopRingtone();
    vi.restoreAllMocks();
  });

  it('completes 20 consecutive exchanges with zero repeated lines in en, te, hi, and mr', () => {
    const langs = ['en', 'te', 'hi', 'mr'] as const;
    const inputs = [
      null,
      'Who is this?',
      'I am walking outside',
      'I feel a little scared',
      'Someone is walking behind me',
      'I am near the bus stop',
      'I got into an auto',
      'The driver took a turn',
      'Yes I am okay',
      'Near the main gate now',
      'I see a medical shop',
      'Still walking toward home',
      'I see people around',
      'Almost at my street',
      'Entering the lane now',
      'Yes please stay on the line',
      'Near the apartment gate',
      'Security guard is here',
      'Going inside the building',
      'Reached home safely',
    ];

    for (const lang of langs) {
      let ctx = createFakeCallContext('Priya', lang);
      const seen = new Set<string>();
      for (const utt of inputs) {
        const res = generateNextCallerResponse(ctx, utt);
        expect(res.line).toBeTruthy();
        expect(seen.has(res.line!), `Duplicate line in ${lang}: ${res.line}`).toBe(false);
        seen.add(res.line!);
        ctx = res.nextContext;
      }
      expect(ctx.history.length).toBeGreaterThanOrEqual(20);
    }
  });

  it('handles empty/unclear speech without repeating "Hello, can you hear me?" and caps silence prompts', () => {
    let ctx = createFakeCallContext('Maa', 'te');
    ctx = generateNextCallerResponse(ctx, null).nextContext; // greeting

    const unclear1 = generateNextCallerResponse(ctx, 'hmm');
    expect(unclear1.line).toBeTruthy();
    expect(unclear1.line).not.toContain('నా మాట వినిపిస్తుందా');

    const unclear2 = generateNextCallerResponse(unclear1.nextContext, '...');
    expect(unclear2.line).toBeTruthy();
    expect(unclear2.line).not.toBe(unclear1.line);

    const unclear3 = generateNextCallerResponse(unclear2.nextContext, '');
    expect(unclear3.line).toBeTruthy();
    expect(unclear3.line).not.toBe(unclear2.line);

    const unclear4 = generateNextCallerResponse(unclear3.nextContext, '');
    expect(unclear4.line).toBeNull();

    // Silence timeouts cap at 2 distinct prompts
    const s1 = generateNextCallerResponse(unclear4.nextContext, null, { isSilenceTimeout: true });
    const s2 = generateNextCallerResponse(s1.nextContext, null, { isSilenceTimeout: true });
    const s3 = generateNextCallerResponse(s2.nextContext, null, { isSilenceTimeout: true });
    expect(s1.line).not.toBe(s2.line);
    expect(s3.line).toBeNull();
  });

  it('deduplicates rapid Quick Reply / speech events and preserves history on mid-call language switch', async () => {
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        lang = 'en-IN';
        rate = 1;
        pitch = 1;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
    vi.stubGlobal('speechSynthesis', {
      speak: vi.fn((u: { onstart?: () => void; onend?: () => void }) => {
        u.onstart?.();
        u.onend?.();
      }),
      cancel: vi.fn(),
      getVoices: () => [],
    });

    render(
      <IncomingCallOverlay
        visible
        callerName="Maa"
        onAnswer={vi.fn()}
        onDecline={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByText('Answer'));
    await waitFor(() => {
      expect(screen.getByText(/Where are you now\? Are you okay\?/i)).toBeInTheDocument();
    });

    // Rapid double-tap on Quick Reply should only trigger 1 user turn due to 1500ms dedupe
    const quickReply = screen.getByRole('button', { name: /Quick Reply/i });
    fireEvent.click(quickReply);
    fireEvent.click(quickReply);

    await waitFor(() => {
      const userTurns = screen.getAllByText('I am walking near the main road');
      expect(userTurns.length).toBe(1);
    });

    // Switching language mid-call must NOT reset transcript or replay English greeting
    fireEvent.click(screen.getByRole('button', { name: /Lang/i }));
    expect(screen.getByText('I am walking near the main road')).toBeInTheDocument();
  });

  it('resets conversation history when a new Fake Call session starts', () => {
    let ctx1 = createFakeCallContext('Maa', 'en');
    ctx1 = generateNextCallerResponse(ctx1, null).nextContext;
    ctx1 = generateNextCallerResponse(ctx1, 'I am scared').nextContext;
    expect(ctx1.history.length).toBe(3);

    const ctx2 = createFakeCallContext('Maa', 'en');
    expect(ctx2.sessionId).not.toBe(ctx1.sessionId);
    expect(ctx2.history.length).toBe(0);
    expect(ctx2.greetingPlayed).toBe(false);
  });

  it('follows casual human conversation topics without looping safety questions', () => {
    let ctx = createFakeCallContext('Ananya', 'en');
    const r0 = generateNextCallerResponse(ctx, null);
    ctx = r0.nextContext;

    const r1 = generateNextCallerResponse(ctx, 'Nothing much');
    expect(r1.line).toMatch(/breakfast|lunch/i);
    expect(r1.line).not.toMatch(/why do you sound worried/i);
    ctx = r1.nextContext;

    const r2 = generateNextCallerResponse(ctx, 'Yes, I did');
    expect(r2.line).toBeTruthy();
    expect(r2.line).not.toBe(r1.line);
    expect(r2.line).not.toMatch(/why do you sound worried/i);
    ctx = r2.nextContext;

    const r3 = generateNextCallerResponse(ctx, 'Had dosa and tea');
    expect(r3.line).toBeTruthy();
    expect(r3.line).not.toBe(r2.line);
  });

  it('inherits global i18n language and supports Female/Male voice switching', async () => {
    await changeLanguage('te');
    render(
      <IncomingCallOverlay
        visible
        callerName="Maa"
        onAnswer={vi.fn()}
        onDecline={vi.fn()}
      />,
    );

    expect(screen.getByText(/అనుకరణ సురక్షిత కాల్/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('సమాధానం'));

    await waitFor(() => {
      expect(screen.getByTestId('fakecall-gender-btn')).toBeInTheDocument();
    });

    const genderBtn = screen.getByTestId('fakecall-gender-btn');
    expect(genderBtn.textContent).toContain('మహిళ');
    fireEvent.click(genderBtn);
    expect(genderBtn.textContent).toContain('పురుషుడు');

    await changeLanguage('en');
  });

  it('uses /api/fakecall/reply when online and falls back seamlessly offline or on 503', async () => {
    let ctx = createFakeCallContext('Priya', 'en');
    ctx = generateNextCallerResponse(ctx, null).nextContext;

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ reply: 'Nice! What did you have for breakfast?', mode: 'online' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const onlineRes = await requestOnlineFakeCallReply(ctx, 'Nothing much', 'female');
    expect(onlineRes.mode).toBe('online');
    expect(onlineRes.line).toBe('Nice! What did you have for breakfast?');

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'unavailable', fallback: true }), { status: 503 }),
    );
    const offlineFallbackRes = await requestOnlineFakeCallReply(onlineRes.nextContext, 'Had idli', 'male');
    expect(offlineFallbackRes.mode).toBe('offline');
    expect(offlineFallbackRes.line).toBeTruthy();
  });
});
