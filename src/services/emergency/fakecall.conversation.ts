import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';

export type FakeCallLanguage = 'en' | 'te';

export interface FakeCallVoiceProfile {
  id: 'calm_guardian' | 'firm_family' | 'reassuring_friend';
  label: string;
  pitch: number;
  rate: number;
}

export const FAKE_CALL_VOICE_PROFILES: readonly FakeCallVoiceProfile[] = [
  { id: 'calm_guardian', label: 'Calm Guardian', pitch: 1.0, rate: 0.96 },
  { id: 'firm_family', label: 'Firm Family', pitch: 0.88, rate: 1.02 },
  { id: 'reassuring_friend', label: 'Reassuring Friend', pitch: 1.1, rate: 0.98 },
];

export function nextVoiceProfile(currentId: FakeCallVoiceProfile['id']): FakeCallVoiceProfile {
  const idx = FAKE_CALL_VOICE_PROFILES.findIndex((v) => v.id === currentId);
  return FAKE_CALL_VOICE_PROFILES[(idx + 1) % FAKE_CALL_VOICE_PROFILES.length]!;
}

export interface FakeCallTurn {
  id: string;
  speaker: 'caller' | 'user' | 'system';
  text: string;
  timestamp: number;
}

export interface FakeCallSessionContext {
  language: FakeCallLanguage;
  callerName: string;
  turnIndex: number;
  lastCallerLine: string;
}

const SCRIPTED_LINES: Record<
  FakeCallLanguage,
  {
    greeting: (caller: string) => string;
    whereCheck: string;
    reassurance: string;
    arrivalSoon: string;
    silencePrompt: string;
    offlineFallback: string;
  }
> = {
  en: {
    greeting: (caller) =>
      `Hello? It's ${caller}. Where have you reached right now? I am waiting near the main gate.`,
    whereCheck:
      'Okay, stay on the line with me. Keep walking toward the lit main road, I can see your route.',
    reassurance:
      'Good, do not hang up. Share the cab or auto number with me if you get in, I am right here.',
    arrivalSoon:
      'I am just two minutes away from the junction now. Keep talking to me until you reach.',
    silencePrompt: 'Hello? Can you hear me? Just say yes if you are still walking.',
    offlineFallback:
      'I can hear you clearly. Keep your phone in your hand and stay on this line with me.',
  },
  te: {
    greeting: (caller) =>
      `హలో? నేను ${caller} మాట్లాడుతున్నాను. నువ్వు ఇప్పుడు ఎక్కడ ఉన్నావు? నేను మెయిన్ గేట్ దగ్గర వేచి ఉన్నాను.`,
    whereCheck:
      'సరే, నాతో లైన్‌లోనే ఉండు. వెలుతురు ఉన్న మెయిన్ రోడ్ వైపు నడుస్తూ ఉండు, నేను దగ్గరలోనే ఉన్నాను.',
    reassurance:
      'పర్వాలేదు, ఫోన్ కట్ చేయకు. ఏదైనా ఆటో లేదా క్యాబ్ ఎక్కితే నంబర్ చెప్పు, నేను లైన్‌లో ఉన్నాను.',
    arrivalSoon:
      'నేను ఇంకా రెండు నిమిషాల్లో జంక్షన్ దగ్గరకు వస్తున్నాను. నువ్వు చేరే వరకు మాట్లాడుతూ ఉండు.',
    silencePrompt: 'హలో? నా మాట వినిపిస్తుందా? నువ్వు నడుస్తుంటే సరే అని చెప్పు.',
    offlineFallback: 'నీ మాట స్పష్టంగా వినిపిస్తోంది. ఫోన్ చేతిలోనే ఉంచుకుని నాతో మాట్లాడుతూ ఉండు.',
  },
};

export function createFakeCallContext(
  callerName: string,
  language: FakeCallLanguage = 'en',
): FakeCallSessionContext {
  return {
    language,
    callerName,
    turnIndex: 0,
    lastCallerLine: '',
  };
}

export function generateNextCallerResponse(
  ctx: FakeCallSessionContext,
  userUtterance: string | null,
  options?: { isSilenceTimeout?: boolean; isOffline?: boolean },
): { line: string; nextContext: FakeCallSessionContext } {
  const pack = SCRIPTED_LINES[ctx.language];
  let line: string;

  if (ctx.turnIndex === 0 && userUtterance === null && !options?.isSilenceTimeout) {
    line = pack.greeting(ctx.callerName);
  } else if (options?.isSilenceTimeout) {
    line = pack.silencePrompt;
  } else if (options?.isOffline && !userUtterance) {
    line = pack.offlineFallback;
  } else {
    const text = (userUtterance ?? '').toLowerCase();
    if (/cab|auto|bus|metro|rickshaw|ఆటో|క్యాబ్|బస్సు/.test(text)) {
      line = pack.reassurance;
    } else if (/near|gate|reach|minute|coming|దగ్గర|వస్తున్నా|గేట్/.test(text)) {
      line = pack.arrivalSoon;
    } else if (/where|location|here|walking|ఎక్కడ|నడుస్తున్నా/.test(text)) {
      line = pack.whereCheck;
    } else {
      const cycle = [pack.whereCheck, pack.reassurance, pack.arrivalSoon];
      line = cycle[ctx.turnIndex % cycle.length]!;
    }
  }

  return {
    line,
    nextContext: {
      ...ctx,
      turnIndex: ctx.turnIndex + 1,
      lastCallerLine: line,
    },
  };
}

export async function speakFakeCallLine(
  text: string,
  language: FakeCallLanguage,
  muted: boolean,
  voiceProfile?: FakeCallVoiceProfile,
): Promise<{ spoken: boolean; error?: string }> {
  if (muted) return { spoken: false };
  if (isAndroidNativeApp()) {
    try {
      const res = await SurakshakNative.speakText({ text, lang: language });
      return { spoken: res.queued };
    } catch (err) {
      return { spoken: false, error: err instanceof Error ? err.message : 'TTS failed' };
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
      utter.rate = voiceProfile?.rate ?? 0.98;
      utter.pitch = voiceProfile?.pitch ?? 1.0;
      window.speechSynthesis.speak(utter);
      return { spoken: true };
    } catch {
      return { spoken: false, error: 'Browser TTS unavailable' };
    }
  }
  return { spoken: false, error: 'TTS unavailable' };
}

export async function stopFakeCallAudio(): Promise<void> {
  if (isAndroidNativeApp()) {
    await SurakshakNative.releaseAudioResources().catch(() => undefined);
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
