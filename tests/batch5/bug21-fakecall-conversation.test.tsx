import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IncomingCallOverlay } from '@/components/features/emergency/FakeCallOverlays';
import {
  createFakeCallContext,
  generateNextCallerResponse,
} from '@/services/emergency/fakecall.conversation';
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
});
