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

  const ctxRef = useRef<FakeCallSessionContext>(createFakeCallContext(callerName, 'en'));
  const silenceTimerRef = useRef<number | null>(null);
  const autoListenTimerRef = useRef<number | null>(null);
  const voiceHoldTimerRef = useRef<number | null>(null);
  const activeCallRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
    if (voiceHoldTimerRef.current !== null) {
      window.clearTimeout(voiceHoldTimerRef.current);
      voiceHoldTimerRef.current = null;
    }
  }, []);

  const endCallCleanup = useCallback(() => {
    activeCallRef.current = false;
    clearTimers();
    setIsListening(false);
    void stopFakeCallAudio();
    onDecline();
  }, [clearTimers, onDecline]);

  useEffect(() => {
    if (!visible) {
      activeCallRef.current = false;
      clearTimers();
      setAnswered(false);
      setElapsed(0);
      setTurns([]);
      setStatusNote(null);
      setIsListening(false);
      void stopFakeCallAudio();
      return;
    }
    ctxRef.current = createFakeCallContext(callerName, language);
  }, [visible, callerName, language, clearTimers]);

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
      const { line, nextContext } = generateNextCallerResponse(ctxRef.current, userText, options);
      ctxRef.current = nextContext;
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
        const res = await speakFakeCallLine(line, nextContext.language, isMuted, voiceProfile);
        if (!res.spoken && res.error) {
          setStatusNote(`${res.error} (showing on-screen dialogue)`);
        }
      }
      // Automatically activate speech recognition after caller finishes speaking
      if (activeCallRef.current && !isMuted) {
        if (autoListenTimerRef.current !== null) {
          window.clearTimeout(autoListenTimerRef.current);
        }
        autoListenTimerRef.current = window.setTimeout(() => {
          if (activeCallRef.current) {
            void startListeningRef.current();
          }
        }, 2200);
      }
    },
    [isMuted, voiceProfile],
  );

  const handleUserSpeech = useCallback(
    (spokenText: string) => {
      clearTimers();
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
    [clearTimers, pushCallerTurn],
  );

  const startListening = useCallback(async () => {
    clearTimers();
    setStatusNote(null);

    if (isAndroidNativeApp()) {
      const perm = await SurakshakNative.requestMicrophonePermission();
      if (!perm.granted) {
        setStatusNote('Microphone permission denied. Use quick reply or offline dialogue.');
        return;
      }
      setIsListening(true);
      const resHandle = await SurakshakNative.addListener('onSpeechResult', (ev) => {
        if (ev.isFinal && ev.text.trim()) {
          void resHandle.remove();
          void errHandle.remove();
          handleUserSpeech(ev.text.trim());
        }
      });
      const errHandle = await SurakshakNative.addListener('onSpeechError', () => {
        setIsListening(false);
        void resHandle.remove();
        void errHandle.remove();
        void pushCallerTurn(null, { isSilenceTimeout: true });
      });
      const startRes = await SurakshakNative.startSpeechRecognition({ lang: language });
      if (!startRes.started) {
        setIsListening(false);
        void resHandle.remove();
        void errHandle.remove();
        setStatusNote(
          startRes.error === 'microphone_permission_denied'
            ? 'Microphone permission denied.'
            : 'Speech recognition unavailable offline — using simulated dialogue.',
        );
        return;
      }
      silenceTimerRef.current = window.setTimeout(() => {
        setIsListening(false);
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
      setStatusNote('Browser speech recognition unavailable. Tap a quick reply or Repeat.');
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      rec.lang = language === 'te' ? 'te-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setIsListening(true);
      rec.onresult = (event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          handleUserSpeech(transcript);
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        setStatusNote('Could not capture voice; tap Repeat or continue with simulated lines.');
      };
      rec.onend = () => setIsListening(false);
      rec.start();
    } catch {
      setIsListening(false);
      setStatusNote('Microphone unavailable.');
    }
  }, [clearTimers, handleUserSpeech, language, pushCallerTurn]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const handleAccept = (): void => {
    activeCallRef.current = true;
    setAnswered(true);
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
    const nextLang: FakeCallLanguage = language === 'en' ? 'te' : 'en';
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
        <div className="mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full bg-white/10 text-3xl font-bold ring-4 ring-white/15">
          {callerName.slice(0, 1).toUpperCase()}
        </div>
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
              onClick={() => setIsMuted((m) => !m)}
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
              {language === 'en' ? 'EN' : 'తెలుగు'}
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
            onClick={endCallCleanup}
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
            onClick={endCallCleanup}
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
