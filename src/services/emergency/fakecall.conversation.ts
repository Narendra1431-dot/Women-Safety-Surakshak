import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';
import type { Language } from '@/types/user.types';

export type FakeCallLanguage = Language;

export type FakeCallAvatarState =
  | 'IDLE'
  | 'INCOMING'
  | 'ANSWERED'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'MUTED'
  | 'ENDED';

export interface FakeCallVoiceProfile {
  id: 'calm_guardian' | 'firm_family' | 'reassuring_friend';
  label: string;
  pitch: number;
  rate: number;
}

export const FAKE_CALL_VOICE_PROFILES: readonly FakeCallVoiceProfile[] = [
  { id: 'calm_guardian', label: 'Calm Guardian', pitch: 1.08, rate: 0.96 },
  { id: 'firm_family', label: 'Firm Family', pitch: 0.96, rate: 1.0 },
  { id: 'reassuring_friend', label: 'Reassuring Friend', pitch: 1.14, rate: 0.98 },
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
  sessionId: string;
  language: FakeCallLanguage;
  callerName: string;
  turnIndex: number;
  greetingPlayed: boolean;
  lastCallerLine: string;
  usedReplyKeys: string[];
  usedLines: string[];
  silenceRetries: number;
  maxSilenceRetries: number;
  dialogueState: FakeCallAvatarState;
}

type ReplyKey =
  | 'identityReply'
  | 'areYouOkay'
  | 'whereNow'
  | 'someoneWithYou'
  | 'whyWorried'
  | 'comeThere'
  | 'stayOnCall'
  | 'travelCheck'
  | 'homeReassurance'
  | 'transitSafety'
  | 'arrivalSoon'
  | 'unsafeGuidance'
  | 'generalFollowUp'
  | 'silencePrompt1'
  | 'silencePrompt2'
  | 'offlineFallback';

const GENERAL_CONVERSATION_KEYS: ReplyKey[] = [
  'areYouOkay',
  'whereNow',
  'someoneWithYou',
  'whyWorried',
  'comeThere',
  'stayOnCall',
  'travelCheck',
  'arrivalSoon',
  'homeReassurance',
  'generalFollowUp',
];

const SCRIPTED_DIALOGUE: Record<
  FakeCallLanguage,
  {
    greeting: (caller: string) => string;
    replies: Record<ReplyKey, (caller: string) => string>;
  }
> = {
  en: {
    greeting: (caller) =>
      `Hi, it's ${caller}. Where are you now? Are you okay?`,
    replies: {
      identityReply: (caller) => `It's ${caller}, your friend. Where are you right now?`,
      areYouOkay: () => 'Are you okay? You sound a little tense, tell me what is happening.',
      whereNow: () => 'Where are you now? Tell me the nearest shop or main road you see.',
      someoneWithYou: () => 'Is someone with you right now, or are you walking alone?',
      whyWorried: () => 'Why do you sound worried? Take a breath and keep talking to me.',
      comeThere: () => 'Do you need me to come there? I can leave right now and meet you.',
      stayOnCall: () => 'Should I stay on the call with you until you reach inside safely?',
      travelCheck: () => 'Okay, where are you going? Are you feeling safe?',
      homeReassurance: () => "That's good. Keep walking steadily and tell me the moment you reach home.",
      transitSafety: () =>
        'Got it. Read the auto or cab number out loud so people nearby hear you are on a call with me.',
      arrivalSoon: () => 'I am just two minutes away from the main gate. Keep talking to me.',
      unsafeGuidance: () =>
        'Stay on the line with me. Walk toward a well-lit shop or crowded main road right now.',
      generalFollowUp: () =>
        'I am right here with you. Tell me what you see ahead so I know your route.',
      silencePrompt1: () => 'Hello? Can you hear me? Say yes if you are still walking.',
      silencePrompt2: () => 'I am still on the line with you. Tap a reply or keep walking safely.',
      offlineFallback: () =>
        'I can hear you. Keep your phone in your hand and stay on this line with me.',
    },
  },
  te: {
    greeting: (caller) =>
      `హలో, నేను ${caller} మాట్లాడుతున్నాను. నువ్వు ఇప్పుడు ఎక్కడ ఉన్నావు? బాగున్నావా?`,
    replies: {
      identityReply: (caller) => `నేను ${caller} ని. నువ్వు ఇప్పుడు ఎక్కడ ఉన్నావు?`,
      areYouOkay: () => 'నువ్వు బాగున్నావా? నీ గొంతు కొంచెం ఆందోళనగా ఉంది, ఏమైంది?',
      whereNow: () => 'నువ్వు ఇప్పుడు ఎక్కడ ఉన్నావు? దగ్గరలో ఏ దుకాణం లేదా మెయిన్ రోడ్ ఉందో చెప్పు.',
      someoneWithYou: () => 'నీతో ఎవరైనా ఉన్నారా, లేక ఒంటరిగా నడుస్తున్నావా?',
      whyWorried: () => 'ఎందుకు కంగారుగా మాట్లాడుతున్నావు? భయపడకు, నాతో మాట్లాడుతూ ఉండు.',
      comeThere: () => 'నేను అక్కడికి రావాలా? చెప్పు, నేను ఇప్పుడే బయలుదేరతాను.',
      stayOnCall: () => 'నువ్వు సురక్షితంగా లోపలికి వెళ్లే వరకు నేను కాల్‌లోనే ఉండాలా?',
      travelCheck: () => 'సరే, ఎటు వైపు వెళ్తున్నావు? సిగ్నల్ దాటిన తర్వాత చెప్పు.',
      homeReassurance: () => 'మంచిది. ఇంటికి చేరే వరకు లైన్‌లోనే ఉండు, చేరిన వెంటనే చెప్పు.',
      transitSafety: () =>
        'సరే, ఆటో లేదా క్యాబ్ నంబర్ గట్టిగా చెప్పు, నేను లైన్‌లో వింటున్నాను.',
      arrivalSoon: () => 'నేను ఇంకా రెండు నిమిషాల్లో మెయిన్ గేట్ దగ్గరకు వస్తున్నాను. మాట్లాడుతూ ఉండు.',
      unsafeGuidance: () =>
        'భయపడకు, నాతో లైన్‌లోనే ఉండు. వెలుతురు ఉన్న దుకాణం లేదా మెయిన్ రోడ్ వైపు నడువు.',
      generalFollowUp: () =>
        'నేను నీతో ఫోన్‌లోనే ఉన్నాను. ముందు ఏముందో చెప్పు, నేను వింటున్నాను.',
      silencePrompt1: () => 'హలో? నా మాట వినిపిస్తుందా? నడుస్తుంటే సరే అని చెప్పు.',
      silencePrompt2: () => 'నేను ఇంకా లైన్‌లోనే ఉన్నాను. సురక్షితంగా నడుస్తూ ఉండు.',
      offlineFallback: () => 'నీ మాట వినిపిస్తోంది. ఫోన్ చేతిలోనే ఉంచుకుని నాతో మాట్లాడుతూ ఉండు.',
    },
  },
  hi: {
    greeting: (caller) =>
      `हेलो, मैं ${caller} बोल रही हूँ। तुम अभी कहाँ हो? क्या तुम ठीक हो?`,
    replies: {
      identityReply: (caller) => `मैं ${caller} हूँ। तुम अभी कहाँ हो?`,
      areYouOkay: () => 'क्या तुम ठीक हो? तुम्हारी आवाज़ थोड़ी घबराई हुई लग रही है।',
      whereNow: () => 'तुम अभी कहाँ हो? मुझे पास की किसी दुकान या मुख्य सड़क का नाम बताओ।',
      someoneWithYou: () => 'क्या तुम्हारे साथ कोई है, या तुम अकेली चल रही हो?',
      whyWorried: () => 'तुम इतनी चिंतित क्यों लग रही हो? गहरी सांस लो और मुझसे बात करती रहो।',
      comeThere: () => 'क्या मुझे वहाँ आने की ज़रूरत है? बोलो तो मैं अभी निकलती हूँ।',
      stayOnCall: () => 'क्या मैं तुम्हारे सुरक्षित अंदर पहुँचने तक कॉल पर बनी रहूँ?',
      travelCheck: () => 'ठीक है, किस तरफ जा रही हो? आगे पहुँचकर मुझे बताना।',
      homeReassurance: () => 'अच्छी बात है। घर पहुँचने पर मुझे बताना, मैं लाइन पर हूँ।',
      transitSafety: () => 'ऑटो या कैब का नंबर ज़ोर से बताओ, ताकि आसपास लोग सुनें कि तुम कॉल पर हो।',
      arrivalSoon: () => 'मैं बस दो मिनट में मेन गेट पर पहुँच रही हूँ। बात करती रहो।',
      unsafeGuidance: () => 'लाइन पर बनी रहो। अभी किसी रोशनी वाली दुकान या मुख्य सड़क की ओर चलो।',
      generalFollowUp: () => 'मैं तुम्हारे साथ कॉल पर हूँ। आराम से चलते हुए बताओ आगे क्या दिख रहा है।',
      silencePrompt1: () => 'हेलो? क्या मेरी आवाज़ आ रही है? हाँ बोलो।',
      silencePrompt2: () => 'मैं अभी भी कॉल पर हूँ। सुरक्षित चलते रहो।',
      offlineFallback: () => 'मुझे आवाज़ आ रही है। फ़ोन हाथ में रखो और बात करती रहो।',
    },
  },
  mr: {
    greeting: (caller) =>
      `हॅलो, मी ${caller} बोलतेय. तू आत्ता कुठे आहेस? तू ठीक आहेस का?`,
    replies: {
      identityReply: (caller) => `मी ${caller} बोलतेय. तू आत्ता कुठे आहेस?`,
      areYouOkay: () => 'तू ठीक आहेस का? तुझा आवाज थोडा घाबरलेला वाटतोय, काय झालं?',
      whereNow: () => 'तू आत्ता कुठे आहेस? जवळच्या दुकानाचे किंवा मुख्य रस्त्याचे नाव सांग.',
      someoneWithYou: () => 'तुझ्यासोबत कोणी आहे का, की तू एकटीच चालत आहेस?',
      whyWorried: () => 'तू इतकी काळजीत का वाटतेस? शांत हो आणि माझ्याशी बोलत राहा.',
      comeThere: () => 'मी तिथे येऊ का? सांग, मी आत्ताच निघते.',
      stayOnCall: () => 'तू सुरक्षित घरात पोहोचेपर्यंत मी कॉलवर राहू का?',
      travelCheck: () => 'ठीक आहे, कोणत्या दिशेने जात आहेस? पुढे पोहोचल्यावर सांग.',
      homeReassurance: () => 'छान. घरी पोहोचल्यावर मला कळव, मी लाईनवर आहे.',
      transitSafety: () => 'रिक्षा किंवा कॅबचा नंबर मोठ्याने सांग, मी ऐकत आहे.',
      arrivalSoon: () => 'मी दोन मिनिटांत मुख्य गेटजवळ येत आहे. बोलत राहा.',
      unsafeGuidance: () => 'माझ्यासोबत लाईनवर राहा. उजेड असलेल्या दुकानाकडे किंवा मुख्य रस्त्याकडे चालत राहा.',
      generalFollowUp: () => 'मी तुझ्यासोबत कॉलवर आहे. सावकाश चालत राहा आणि पुढे काय दिसते ते सांग.',
      silencePrompt1: () => 'हॅलो? माझा आवाज येतोय का? होय म्हण.',
      silencePrompt2: () => 'मी अजूनही कॉलवर आहे. सुरक्षित चालत राहा.',
      offlineFallback: () => 'तुझा आवाज येतोय. फोन हातात ठेव आणि बोलत राहा.',
    },
  },
};

export function createFakeCallContext(
  callerName: string,
  language: FakeCallLanguage = 'en',
): FakeCallSessionContext {
  return {
    sessionId: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    language,
    callerName,
    turnIndex: 0,
    greetingPlayed: false,
    lastCallerLine: '',
    usedReplyKeys: [],
    usedLines: [],
    silenceRetries: 0,
    maxSilenceRetries: 2,
    dialogueState: 'INCOMING',
  };
}

function pickUnusedKey(
  candidates: ReplyKey[],
  usedKeys: string[],
  usedLines: string[],
  pack: (typeof SCRIPTED_DIALOGUE)['en'],
  callerName: string,
): ReplyKey {
  const pool = [...candidates, ...GENERAL_CONVERSATION_KEYS];
  for (const key of pool) {
    const line = pack.replies[key](callerName);
    if (!usedKeys.includes(key) && !usedLines.includes(line)) {
      return key;
    }
  }
  const lastKey = usedKeys[usedKeys.length - 1];
  return pool.find((k) => k !== lastKey) ?? candidates[0]!;
}

export function generateNextCallerResponse(
  ctx: FakeCallSessionContext,
  userUtterance: string | null,
  options?: { isSilenceTimeout?: boolean; isOffline?: boolean },
): { line: string | null; nextContext: FakeCallSessionContext } {
  const pack = SCRIPTED_DIALOGUE[ctx.language] ?? SCRIPTED_DIALOGUE.en;

  // Strictly one greeting per call session
  if (!ctx.greetingPlayed && userUtterance === null && !options?.isSilenceTimeout) {
    const line = pack.greeting(ctx.callerName);
    return {
      line,
      nextContext: {
        ...ctx,
        turnIndex: ctx.turnIndex + 1,
        greetingPlayed: true,
        lastCallerLine: line,
        usedLines: [...(ctx.usedLines ?? []), line],
      },
    };
  }

  // Silence timeout handling: max 2 gentle prompts, never repeat endlessly
  if (options?.isSilenceTimeout) {
    if (ctx.silenceRetries >= ctx.maxSilenceRetries) {
      return {
        line: null,
        nextContext: {
          ...ctx,
          dialogueState: 'LISTENING',
        },
      };
    }
    const key: ReplyKey = ctx.silenceRetries === 0 ? 'silencePrompt1' : 'silencePrompt2';
    const line = pack.replies[key](ctx.callerName);
    return {
      line,
      nextContext: {
        ...ctx,
        turnIndex: ctx.turnIndex + 1,
        silenceRetries: ctx.silenceRetries + 1,
        lastCallerLine: line,
        usedReplyKeys: [...ctx.usedReplyKeys, key],
        usedLines: [...(ctx.usedLines ?? []), line],
      },
    };
  }

  if (options?.isOffline && !userUtterance) {
    const line = pack.replies.offlineFallback(ctx.callerName);
    return {
      line,
      nextContext: {
        ...ctx,
        turnIndex: ctx.turnIndex + 1,
        lastCallerLine: line,
        usedReplyKeys: [...ctx.usedReplyKeys, 'offlineFallback'],
        usedLines: [...(ctx.usedLines ?? []), line],
      },
    };
  }

  const text = (userUtterance ?? '').toLowerCase();
  let candidates: ReplyKey[];

  if (/who|name|kaun|kon|evaru|ఎవరు|कौन/.test(text)) {
    candidates = ['identityReply', 'whereNow', 'areYouOkay'];
  } else if (/home|house|reach|arrived|ఇంటి|घर|घरी/.test(text)) {
    candidates = ['homeReassurance', 'stayOnCall', 'arrivalSoon'];
  } else if (/scared|follow|help|unsafe|danger|worried|tense|భయం|సహాయం|डर|मदद|भीती/.test(text)) {
    candidates = ['unsafeGuidance', 'whyWorried', 'someoneWithYou', 'comeThere', 'stayOnCall'];
  } else if (/alone|someone|person|man|stranger|ఒంటరి|अकेली|एकटी/.test(text)) {
    candidates = ['someoneWithYou', 'comeThere', 'unsafeGuidance', 'stayOnCall'];
  } else if (/cab|auto|bus|metro|rickshaw|train|ఆటో|క్యాబ్|బస్సు|ऑटो|रिक्षा/.test(text)) {
    candidates = ['transitSafety', 'whereNow', 'stayOnCall', 'arrivalSoon'];
  } else if (/travel|outside|walking|way|going|yes|yeah|okay|ప్రయాణం|బయట|అవును|हाँ|हो/.test(text)) {
    candidates = ['travelCheck', 'whereNow', 'areYouOkay', 'someoneWithYou', 'comeThere', 'stayOnCall'];
  } else if (/near|gate|minute|coming|దగ్గర|వస్తున్నా|గేట్|पास|जवळ/.test(text)) {
    candidates = ['arrivalSoon', 'stayOnCall', 'homeReassurance'];
  } else {
    candidates = ['areYouOkay', 'whereNow', 'someoneWithYou', 'whyWorried', 'comeThere', 'stayOnCall'];
  }

  const chosenKey = pickUnusedKey(candidates, ctx.usedReplyKeys, ctx.usedLines ?? [], pack, ctx.callerName);
  const line = pack.replies[chosenKey](ctx.callerName);

  return {
    line,
    nextContext: {
      ...ctx,
      turnIndex: ctx.turnIndex + 1,
      silenceRetries: 0,
      lastCallerLine: line,
      usedReplyKeys: [...ctx.usedReplyKeys, chosenKey],
      usedLines: [...(ctx.usedLines ?? []), line],
    },
  };
}

export async function speakFakeCallLine(
  text: string,
  language: FakeCallLanguage,
  muted: boolean,
  voiceProfile?: FakeCallVoiceProfile,
  callbacks?: { onStart?: () => void; onEnd?: () => void },
): Promise<{ spoken: boolean; error?: string }> {
  if (muted || sosAudioSuppressor.isSuppressed()) {
    callbacks?.onEnd?.();
    return { spoken: false };
  }
  if (isAndroidNativeApp()) {
    try {
      const res = await SurakshakNative.speakText({
        text,
        lang: language,
        rate: voiceProfile?.rate ?? 0.98,
        queueMode: 'flush',
      });
      if (!res.queued) {
        callbacks?.onEnd?.();
      }
      return { spoken: res.queued };
    } catch (err) {
      callbacks?.onEnd?.();
      return { spoken: false, error: err instanceof Error ? err.message : 'TTS failed' };
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang =
        language === 'te'
          ? 'te-IN'
          : language === 'hi'
            ? 'hi-IN'
            : language === 'mr'
              ? 'mr-IN'
              : 'en-IN';
      utter.rate = voiceProfile?.rate ?? 0.98;
      utter.pitch = voiceProfile?.pitch ?? 1.08;
      utter.onstart = () => {
        if (!sosAudioSuppressor.isSuppressed()) {
          callbacks?.onStart?.();
        }
      };
      utter.onend = () => callbacks?.onEnd?.();
      utter.onerror = () => callbacks?.onEnd?.();
      window.speechSynthesis.speak(utter);
      return { spoken: true };
    } catch {
      callbacks?.onEnd?.();
      return { spoken: false, error: 'Browser TTS unavailable' };
    }
  }
  callbacks?.onEnd?.();
  return { spoken: false, error: 'TTS unavailable' };
}

export async function stopFakeCallAudio(): Promise<void> {
  if (isAndroidNativeApp()) {
    await SurakshakNative.stopSpeaking().catch(() => undefined);
    await SurakshakNative.stopSpeechRecognition().catch(() => undefined);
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
