import {
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FAKE_CALL_DELAY_OPTIONS_SECONDS } from '@/constants/config';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import {
  createFakeCallContext,
  FAKE_CALL_VOICE_PROFILES,
  type FakeCallAvatarState,
  type FakeCallLanguage,
  type FakeCallSessionContext,
  type FakeCallTurn,
  type FakeCallVoiceProfile,
  generateNextCallerResponse,
  nextVoiceProfile,
  speakFakeCallLine,
  stopFakeCallAudio,
} from '@/services/emergency/fakecall.conversation';
import { formatSecondsAsClock } from '@/utils/date.utils';

interface FakeCallSchedulerProps {
  visible: boolean;
  onSchedule: (callerName: string, callerNumber: string, delaySeconds: number) => void;
  onClose: () => void;
}

export function FakeCallScheduler({
  visible,
  onSchedule,
  onClose,
}: FakeCallSchedulerProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [callerName, setCallerName] = useState('Maa');
  const [callerNumber, setCallerNumber] = useState('Simulated (+91 90000 00000)');
  const [delaySeconds, setDelaySeconds] = useState<number>(0);

  if (!visible) return null;

  const labelForDelay = (secs: number): string => {
    if (secs === 0) return t('emergency.now');
    if (secs === 60) return t('emergency.minutesShort', { count: 1 });
    return t('emergency.minutesShort', { count: 5 });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl dark:bg-charcoal dark:text-off-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PhoneIncoming className="h-5 w-5 text-[#059669]" />
            <h3 className="text-lg font-bold">{t('emergency.fakeCall')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-full p-1.5 text-stone hover:bg-off-white dark:text-dark-text-secondary dark:hover:bg-dark-border cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
          Simulated Safety Call: Plays an interactive local voice script. Does not place or receive
          a real cellular call.
        </p>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              {t('emergency.callerName')}
            </label>
            <input
              type="text"
              value={callerName}
              onChange={(e) => setCallerName(e.target.value)}
              placeholder={t('emergency.callerNameDefault')}
              className="mt-1.5 w-full rounded-xl border border-stone/25 bg-off-white px-3.5 py-2.5 text-sm text-ink focus:border-shakti-purple focus:outline-none dark:border-dark-border dark:bg-near-black dark:text-off-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              Simulated Caller Label
            </label>
            <input
              type="text"
              value={callerNumber}
              onChange={(e) => setCallerNumber(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-stone/25 bg-off-white px-3.5 py-2.5 text-sm text-ink focus:border-shakti-purple focus:outline-none dark:border-dark-border dark:bg-near-black dark:text-off-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              {t('emergency.callDelay')}
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {FAKE_CALL_DELAY_OPTIONS_SECONDS.map((secs) => {
                const selected = delaySeconds === secs;
                return (
                  <button
                    key={secs}
                    type="button"
                    onClick={() => setDelaySeconds(secs)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'border-[#059669] bg-[#059669]/10 text-[#059669]'
                        : 'border-stone/20 text-stone hover:bg-off-white dark:border-dark-border dark:text-dark-text-secondary'
                    }`}
                  >
                    {labelForDelay(secs)}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onSchedule(
                callerName.trim() || t('emergency.callerNameDefault'),
                callerNumber.trim() || 'Simulated Call',
                delaySeconds,
              );
              onClose();
            }}
            className="w-full rounded-xl bg-[#059669] py-3 text-sm font-bold text-white shadow hover:bg-[#047857] cursor-pointer"
          >
            {delaySeconds === 0 ? 'Ring Immediately' : t('emergency.scheduleCall')}
          </button>
        </div>
      </div>
    </div>
  );
}

function FakeCallFemaleAvatar({
  state,
  callerName,
}: {
  state: FakeCallAvatarState;
  callerName: string;
}): React.JSX.Element {
  const isSpeaking = state === 'SPEAKING';
  const isListening = state === 'LISTENING';
  const isMuted = state === 'MUTED';

  return (
    <div
      data-testid="fakecall-avatar"
      data-avatar-state={state}
      className="relative mx-auto mt-3 flex flex-col items-center"
    >
      <div
        className={`relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-b from-purple-500/30 to-indigo-900/60 ring-4 transition-all ${
          isSpeaking
            ? 'ring-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.45)]'
            : isListening
              ? 'ring-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.4)]'
              : 'ring-white/20'
        }`}
      >
        {isListening && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-sky-400 animate-ping opacity-45"
          />
        )}
        {/* Consistent female portrait SVG with state-driven expression & lip sync */}
        <svg viewBox="0 0 96 96" className="h-20 w-20" aria-label={callerName}>
          {/* Hair back */}
          <path
            d="M22 44 C22 20, 74 20, 74 44 L76 74 C76 78, 66 80, 48 80 C30 80, 20 78, 20 74 Z"
            fill="#1e1b4b"
          />
          {/* Shoulders */}
          <path d="M24 88 C26 70, 70 70, 72 88 Z" fill="#6d28d9" />
          {/* Face */}
          <ellipse cx="48" cy="46" rx="19" ry="22" fill="#f3c6a5" />
          {/* Hair bangs */}
          <path d="M29 38 C32 22, 64 22, 67 38 C60 30, 36 30, 29 38 Z" fill="#1e1b4b" />
          {/* Eyes */}
          <circle cx="41" cy="44" r="2.2" fill="#1f2937" />
          <circle cx="55" cy="44" r="2.2" fill="#1f2937" />
          {/* Eyebrows (raised slightly when listening/thinking) */}
          <path
            d={isListening ? 'M36 38 Q41 35 45 38' : 'M36 39 Q41 38 45 39'}
            stroke="#1e1b4b"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d={isListening ? 'M51 38 Q55 35 60 38' : 'M51 39 Q55 38 60 39'}
            stroke="#1e1b4b"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
          />
          {/* Mouth: animated ellipse ONLY when SPEAKING, soft smile otherwise */}
          {isSpeaking ? (
            <ellipse
              cx="48"
              cy="56"
              rx="4.8"
              ry="3.4"
              fill="#9f1239"
              className="animate-pulse"
            />
          ) : (
            <path
              d={isMuted ? 'M43 56 L53 56' : 'M42 55 Q48 59 54 55'}
              stroke="#9f1239"
              strokeWidth="2"
              fill="none"
              strokeLinecap="round"
            />
          )}
        </svg>
      </div>
      <span
        data-testid="fakecall-avatar-label"
        className="mt-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/80"
      >
        {state === 'SPEAKING'
          ? 'Speaking'
          : state === 'LISTENING'
            ? 'Listening'
            : state === 'THINKING'
              ? 'Thinking'
              : state === 'MUTED'
                ? 'Mic Muted'
                : state === 'INCOMING'
                  ? 'Incoming'
                  : state === 'ENDED'
                    ? 'Ended'
                    : 'Connected'}
      </span>
    </div>
  );
}

interface IncomingCallOverlayProps {
  visible: boolean;
  callerName: string;
  callerNumber?: string;
  onAnswer: () => void;
  onDecline: () => void;
}

export function IncomingCallOverlay({
  visible,
  callerName,
  callerNumber = 'Simulated Safety Call',
  onAnswer,
  onDecline,
}: IncomingCallOverlayProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [answered, setAnswered] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [language, setLanguage] = useState<FakeCallLanguage>('en');
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [voiceProfile, setVoiceProfile] = useState<FakeCallVoiceProfile>(FAKE_CALL_VOICE_PROFILES[0]!);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [turns, setTurns] = useState<FakeCallTurn[]>([]);
  const [avatarState, setAvatarState] = useState<FakeCallAvatarState>('IDLE');

  const ctxRef = useRef<FakeCallSessionContext>(createFakeCallContext(callerName, 'en'));
  const silenceTimerRef = useRef<number | null>(null);
  const autoListenTimerRef = useRef<number | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const voiceHoldTimerRef = useRef<number | null>(null);
  const activeCallRef = useRef(false);
  const endedOnceRef = useRef(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const webRecRef = useRef<any>(null);
  const nativeHandlesRef = useRef<Array<{ remove: () => Promise<void> }>>([]);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (voiceHoldTimerRef.current !== null) {
      window.clearTimeout(voiceHoldTimerRef.current);
      voiceHoldTimerRef.current = null;
    }
  }, []);

  const cleanupListenersAndRec = useCallback(() => {
    const handles = nativeHandlesRef.current.splice(0);
    for (const h of handles) {
      void h.remove().catch(() => undefined);
    }
    if (webRecRef.current) {
      try {
        webRecRef.current.onresult = null;
        webRecRef.current.onerror = null;
        webRecRef.current.onend = null;
        webRecRef.current.abort?.();
        webRecRef.current.stop?.();
      } catch {
        // ignore
      }
      webRecRef.current = null;
    }
  }, []);

  const endFakeCallSession = useCallback(() => {
    activeCallRef.current = false;
    clearTimers();
    cleanupListenersAndRec();
    setIsListening(false);
    setAvatarState('ENDED');
    void stopFakeCallAudio();
    if (!endedOnceRef.current) {
      endedOnceRef.current = true;
      onDecline();
    }
  }, [clearTimers, cleanupListenersAndRec, onDecline]);

  useEffect(() => {
    if (!visible) {
      activeCallRef.current = false;
      endedOnceRef.current = false;
      clearTimers();
      cleanupListenersAndRec();
      setAnswered(false);
      setElapsed(0);
      setTurns([]);
      setStatusNote(null);
      setIsListening(false);
      setAvatarState('IDLE');
      void stopFakeCallAudio();
      return;
    }
    endedOnceRef.current = false;
    setAvatarState('INCOMING');
    ctxRef.current = createFakeCallContext(callerName, language);
  }, [visible, callerName, language, clearTimers, cleanupListenersAndRec]);

  useEffect(() => {
    if (!visible || !answered) return;
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [visible, answered]);

  const startListeningRef = useRef<() => Promise<void>>(async () => undefined);

  const pushCallerTurn = useCallback(
    async (
      userText: string | null,
      options?: { isSilenceTimeout?: boolean; isOffline?: boolean },
    ) => {
      if (!activeCallRef.current) return;
      const sessionId = ctxRef.current.sessionId;
      setAvatarState('THINKING');

      const { line, nextContext } = generateNextCallerResponse(ctxRef.current, userText, options);
      ctxRef.current = nextContext;

      if (!line) {
        // Max silence retries reached -> wait quietly in LISTENING/ANSWERED without repeating
        setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
        return;
      }

      setTurns((prev) => [
        ...prev,
        {
          id: `caller_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          speaker: 'caller',
          text: line,
          timestamp: Date.now(),
        },
      ]);

      if (!isMuted) {
        setAvatarState('SPEAKING');
        const res = await speakFakeCallLine(line, nextContext.language, isMuted, voiceProfile);
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
        if (!res.spoken && res.error) {
          setStatusNote(`${res.error} (showing on-screen dialogue)`);
        }
        if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
        speakTimerRef.current = window.setTimeout(() => {
          if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
          setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
        }, 2000);
      } else {
        setAvatarState('MUTED');
      }

      // Automatically activate speech recognition after caller finishes speaking
      if (activeCallRef.current && !isMuted) {
        if (autoListenTimerRef.current !== null) {
          window.clearTimeout(autoListenTimerRef.current);
        }
        autoListenTimerRef.current = window.setTimeout(() => {
          if (activeCallRef.current && ctxRef.current.sessionId === sessionId) {
            void startListeningRef.current();
          }
        }, 2200);
      }
    },
    [isMuted, voiceProfile],
  );

  const handleUserSpeech = useCallback(
    (spokenText: string) => {
      if (!activeCallRef.current) return;
      clearTimers();
      cleanupListenersAndRec();
      setIsListening(false);
      setTurns((prev) => [
        ...prev,
        {
          id: `user_${Date.now()}`,
          speaker: 'user',
          text: spokenText,
          timestamp: Date.now(),
        },
      ]);
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      void pushCallerTurn(spokenText, { isOffline });
    },
    [clearTimers, cleanupListenersAndRec, pushCallerTurn],
  );

  const startListening = useCallback(async () => {
    if (!activeCallRef.current) return;
    const sessionId = ctxRef.current.sessionId;
    clearTimers();
    cleanupListenersAndRec();
    setStatusNote(null);

    if (isAndroidNativeApp()) {
      const perm = await SurakshakNative.requestMicrophonePermission();
      if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
      if (!perm.granted) {
        setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
        setStatusNote('Microphone permission denied. Use quick reply or offline dialogue.');
        return;
      }
      setIsListening(true);
      setAvatarState('LISTENING');
      const resHandle = await SurakshakNative.addListener('onSpeechResult', (ev) => {
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
        if (ev.isFinal && ev.text.trim()) {
          cleanupListenersAndRec();
          handleUserSpeech(ev.text.trim());
        }
      });
      const errHandle = await SurakshakNative.addListener('onSpeechError', () => {
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
        setIsListening(false);
        setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
        cleanupListenersAndRec();
        void pushCallerTurn(null, { isSilenceTimeout: true });
      });
      nativeHandlesRef.current.push(resHandle, errHandle);
      const startRes = await SurakshakNative.startSpeechRecognition({ lang: language });
      if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) {
        cleanupListenersAndRec();
        return;
      }
      if (!startRes.started) {
        setIsListening(false);
        setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
        cleanupListenersAndRec();
        setStatusNote(
          startRes.error === 'microphone_permission_denied'
            ? 'Microphone permission denied.'
            : 'Speech recognition unavailable offline — using simulated dialogue.',
        );
        return;
      }
      silenceTimerRef.current = window.setTimeout(() => {
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
        setIsListening(false);
        cleanupListenersAndRec();
        void SurakshakNative.stopSpeechRecognition().catch(() => undefined);
        void pushCallerTurn(null, { isSilenceTimeout: true });
      }, 7000);
      return;
    }

    // Web SpeechRecognition fallback
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ??
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (typeof SpeechRec !== 'function') {
      setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
      setStatusNote('Browser speech recognition unavailable. Tap Quick Reply or Repeat.');
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      webRecRef.current = rec;
      rec.lang =
        language === 'te'
          ? 'te-IN'
          : language === 'hi'
            ? 'hi-IN'
            : language === 'mr'
              ? 'mr-IN'
              : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setIsListening(true);
      setAvatarState('LISTENING');
      rec.onresult = (event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => {
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          handleUserSpeech(transcript);
        }
      };
      rec.onerror = () => {
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
        setIsListening(false);
        setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
        setStatusNote('Could not capture voice; tap Repeat or Quick Reply.');
      };
      rec.onend = () => {
        if (!activeCallRef.current) return;
        setIsListening(false);
      };
      rec.start();
    } catch {
      setIsListening(false);
      setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
      setStatusNote('Microphone unavailable.');
    }
  }, [clearTimers, cleanupListenersAndRec, handleUserSpeech, isMuted, language, pushCallerTurn]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const handleAccept = (): void => {
    activeCallRef.current = true;
    endedOnceRef.current = false;
    setAnswered(true);
    setAvatarState('ANSWERED');
    onAnswer();
    ctxRef.current = createFakeCallContext(callerName, language);
    void pushCallerTurn(null);
  };

  const handleRepeat = (): void => {
    const last = ctxRef.current.lastCallerLine;
    if (!last) return;
    void speakFakeCallLine(last, language, isMuted, voiceProfile);
  };

  const handleVoicePointerDown = (): void => {
    if (voiceHoldTimerRef.current !== null) {
      window.clearTimeout(voiceHoldTimerRef.current);
    }
    voiceHoldTimerRef.current = window.setTimeout(() => {
      voiceHoldTimerRef.current = null;
      setVoiceProfile((prev) => nextVoiceProfile(prev.id));
    }, 600);
  };

  const handleVoicePointerUp = (): void => {
    if (voiceHoldTimerRef.current !== null) {
      window.clearTimeout(voiceHoldTimerRef.current);
      voiceHoldTimerRef.current = null;
    }
  };

  const toggleLanguage = (): void => {
    const order: FakeCallLanguage[] = ['en', 'te', 'hi', 'mr'];
    const nextLang = order[(order.indexOf(language) + 1) % order.length] ?? 'en';
    setLanguage(nextLang);
    ctxRef.current = { ...ctxRef.current, language: nextLang };
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="incoming-call-overlay"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-b from-[#111827] via-[#0f172a] to-black px-6 py-10 text-white"
    >
      <div className="w-full max-w-md text-center">
        <span className="inline-block rounded-full bg-amber-500/20 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-300">
          Simulated Safety Call • Not a Real Call
        </span>
        <p className="mt-2 text-xs font-medium uppercase tracking-widest text-emerald-400">
          {answered ? t('emergency.inCall') : t('emergency.incomingCall')}
        </p>
        <FakeCallFemaleAvatar state={avatarState} callerName={callerName} />
        <h2 className="mt-3 text-2xl font-bold">{callerName}</h2>
        <p className="mt-1 text-xs text-white/70 tabular-nums">
          {answered ? `${callerNumber} • ${formatSecondsAsClock(elapsed)}` : callerNumber}
        </p>
      </div>

      {answered ? (
        <div className="flex w-full max-w-md flex-col items-center gap-4">
          {/* Conversation Transcript */}
          <div className="max-h-44 w-full space-y-2 overflow-y-auto rounded-2xl bg-white/10 p-3 text-left text-xs">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`rounded-xl px-3 py-2 ${
                  turn.speaker === 'caller'
                    ? 'bg-emerald-500/20 text-emerald-100'
                    : 'bg-white/15 text-white'
                }`}
              >
                <span className="font-bold uppercase text-[10px] opacity-75">
                  {turn.speaker === 'caller' ? callerName : 'You'}:{' '}
                </span>
                <span>{turn.text}</span>
              </div>
            ))}
          </div>

          {statusNote && <p className="text-[11px] text-amber-300 text-center">{statusNote}</p>}

          {/* Controls */}
          <div className="grid w-full grid-cols-4 gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setIsMuted((m) => {
                  const next = !m;
                  if (next) {
                    void stopFakeCallAudio();
                    setAvatarState('MUTED');
                  } else if (activeCallRef.current) {
                    setAvatarState('ANSWERED');
                  }
                  return next;
                });
              }}
              className={`flex flex-col items-center gap-1 rounded-xl py-2.5 cursor-pointer ${
                isMuted ? 'bg-amber-500/30 text-amber-200' : 'bg-white/10 text-white'
              }`}
            >
              {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {isMuted ? 'Muted' : 'Mute'}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !isSpeaker;
                setIsSpeaker(next);
                if (isAndroidNativeApp()) {
                  void SurakshakNative.setSpeakerphoneOn({ enabled: next }).catch(() => undefined);
                }
              }}
              className={`flex flex-col items-center gap-1 rounded-xl py-2.5 cursor-pointer ${
                isSpeaker ? 'bg-emerald-500/25 text-emerald-200' : 'bg-white/10 text-white'
              }`}
            >
              {isSpeaker ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              Speaker
            </button>

            <button
              type="button"
              onClick={handleRepeat}
              className="flex flex-col items-center gap-1 rounded-xl bg-white/10 py-2.5 text-white cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Repeat
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="flex flex-col items-center justify-center gap-1 rounded-xl bg-white/10 py-2.5 font-bold text-white cursor-pointer"
            >
              {language === 'en' ? 'EN' : language === 'te' ? 'తెలుగు' : language === 'hi' ? 'हिन्दी' : 'मराठी'}
              <span className="text-[10px] font-normal opacity-75">Lang</span>
            </button>
          </div>

          <div className="flex w-full items-center justify-between gap-2">
            <button
              type="button"
              onPointerDown={handleVoicePointerDown}
              onPointerUp={handleVoicePointerUp}
              onPointerLeave={handleVoicePointerUp}
              onPointerCancel={handleVoicePointerUp}
              data-testid="fakecall-voice-btn"
              className="flex-1 rounded-xl bg-white/10 px-3 py-2.5 text-left text-xs text-white cursor-pointer select-none"
            >
              <span className="block font-bold">
                Voice: {voiceProfile.label}
              </span>
              <span className="block text-[10px] text-white/70">
                Long-press (0.6s) to switch voice • {isListening ? 'Listening automatically…' : 'Auto-listening active'}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleUserSpeech(
                  language === 'te' ? 'నేను మెయిన్ రోడ్ దగ్గర నడుస్తున్నాను' : 'I am walking near the main road',
                )
              }
              className="rounded-xl bg-white/15 px-3 py-3 text-xs font-semibold text-white cursor-pointer"
            >
              Quick Reply
            </button>
          </div>

          <button
            type="button"
            onClick={endFakeCallSession}
            aria-label={t('emergency.endCall')}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-error-red text-white shadow-lg cursor-pointer"
          >
            <PhoneOff className="h-7 w-7" />
          </button>
        </div>
      ) : (
        <div className="flex w-full max-w-xs items-center justify-around">
          <button
            type="button"
            onClick={endFakeCallSession}
            className="flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-error-red text-white shadow-lg">
              <PhoneOff className="h-7 w-7" />
            </span>
            <span className="text-xs text-white/80">{t('emergency.decline')}</span>
          </button>

          <button
            type="button"
            onClick={handleAccept}
            className="flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#059669] text-white shadow-lg animate-bounce">
              <Phone className="h-7 w-7" />
            </span>
            <span className="text-xs text-white/80">{t('emergency.answer')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
