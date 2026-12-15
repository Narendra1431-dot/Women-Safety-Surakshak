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
  type FakeCallVoiceGender,
  type FakeCallVoiceProfile,
  generateNextCallerResponse,
  getDefaultVoiceProfileForGender,
  nextVoiceProfile,
  normalizeFakeCallLanguage,
  requestOnlineFakeCallReply,
  speakFakeCallLine,
  stopFakeCallAudio,
} from '@/services/emergency/fakecall.conversation';
import { sirenService } from '@/services/siren.service';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';
import { formatSecondsAsClock } from '@/utils/date.utils';
import { useSafetySettingsStore } from '@/stores/safety-settings.store';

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
  const [voiceGender, setVoiceGender] = useState<FakeCallVoiceGender>(() => {
    try {
      return localStorage.getItem('ws_fakecall_voice_gender') === 'male' ? 'male' : 'female';
    } catch {
      return 'female';
    }
  });
  const ringtoneVolume = useSafetySettingsStore((s) => s.fakeCallRingtoneVolume);
  const updateSafetySettings = useSafetySettingsStore((s) => s.updateSettings);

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
          {t('ui.simulatedCallBanner')}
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
              {t('ui.simulatedCallerLabel')}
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

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
                {t('emergency.ringtoneVolume', 'Ringtone Volume')}
              </label>
              <span className="text-xs font-bold text-[#059669]">
                {Math.round(ringtoneVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round(ringtoneVolume * 100)}
              onChange={(e) =>
                updateSafetySettings({ fakeCallRingtoneVolume: Number(e.target.value) / 100 })
              }
              aria-label={t('emergency.ringtoneVolume', 'Ringtone Volume')}
              className="mt-1.5 w-full accent-[#059669] cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone dark:text-dark-text-secondary">
              {t('ui.fakeCallVoiceLabel', 'Voice')}
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(['female', 'male'] as const).map((g) => {
                const selected = voiceGender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setVoiceGender(g);
                      try {
                        localStorage.setItem('ws_fakecall_voice_gender', g);
                      } catch {
                        // ignore storage errors
                      }
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'border-[#059669] bg-[#059669]/10 text-[#059669]'
                        : 'border-stone/20 text-stone hover:bg-off-white dark:border-dark-border dark:text-dark-text-secondary'
                    }`}
                  >
                    {g === 'female'
                      ? t('ui.fakeCallFemaleVoice', 'Female')
                      : t('ui.fakeCallMaleVoice', 'Male')}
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
            {delaySeconds === 0 ? t('ui.ringImmediately') : t('emergency.scheduleCall')}
          </button>
        </div>
      </div>
    </div>
  );
}

function FakeCallFemaleAvatar({
  state,
  callerName,
  gender = 'female',
}: {
  state: FakeCallAvatarState;
  callerName: string;
  gender?: FakeCallVoiceGender;
}): React.JSX.Element {
  const { t } = useTranslation();
  const isSpeaking = state === 'SPEAKING';
  const isListening = state === 'LISTENING';
  const isThinking = state === 'THINKING';
  const isRinging = state === 'INCOMING';
  const isMuted = state === 'MUTED';
  const isMale = gender === 'male';

  return (
    <div
      data-testid="fakecall-avatar"
      data-avatar-state={state}
      className="relative mx-auto mt-3 flex flex-col items-center"
    >
      <div
        className={`relative flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-purple-500/35 via-indigo-800/50 to-indigo-950/80 ring-4 transition-all duration-300 ${
          isSpeaking
            ? 'scale-105 ring-emerald-400 shadow-[0_0_28px_rgba(52,211,153,0.5)]'
            : isListening
              ? 'ring-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.45)]'
              : isRinging
                ? 'ring-emerald-300/80 shadow-[0_0_22px_rgba(16,185,129,0.4)]'
                : 'ring-white/25'
        }`}
      >
        {(isListening || isRinging) && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-full border-2 animate-ping opacity-40 ${
              isRinging ? 'border-emerald-400' : 'border-sky-400'
            }`}
          />
        )}
        {/* Offline vector female caller portrait with speech-synced mouth and state expressions */}
        <svg viewBox="0 0 96 96" className="h-24 w-24 rounded-full" aria-label={callerName}>
          <defs>
            <linearGradient id="fcSkin" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f6cfb2" />
              <stop offset="100%" stopColor="#e5ae87" />
            </linearGradient>
            <linearGradient id="fcHair" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#312e81" />
            </linearGradient>
          </defs>
          {/* Hair back & waves */}
          {!isMale && (
            <path
              d="M20 44 C20 18, 76 18, 76 44 L79 76 C79 81, 68 84, 48 84 C28 84, 17 81, 17 76 Z"
              fill="url(#fcHair)"
            />
          )}
          {/* Neck & shoulders */}
          <rect x="42" y="63" width="12" height="12" rx="5" fill="#e5ae87" />
          <path d="M22 92 C24 72, 72 72, 74 92 Z" fill={isMale ? '#1d4ed8' : '#6d28d9'} />
          {/* Earrings */}
          {!isMale && (
            <>
              <circle cx="28" cy="52" r="2.1" fill="#fbbf24" />
              <circle cx="68" cy="52" r="2.1" fill="#fbbf24" />
            </>
          )}
          {/* Face */}
          <ellipse cx="48" cy="46" rx="19" ry="22" fill="url(#fcSkin)" />
          {/* Subtle blush */}
          {!isMale && (
            <>
              <ellipse cx="36" cy="51" rx="3.5" ry="1.8" fill="#f43f5e" opacity="0.18" />
              <ellipse cx="60" cy="51" rx="3.5" ry="1.8" fill="#f43f5e" opacity="0.18" />
            </>
          )}
          {/* Hair */}
          <path
            d={isMale ? 'M28 38 C30 18, 66 18, 68 38 C60 28, 36 28, 28 38 Z' : 'M29 37 C33 21, 63 21, 67 37 C59 29, 37 29, 29 37 Z'}
            fill="url(#fcHair)"
          />
          {/* Eyes */}
          <ellipse cx="41" cy="44" rx="2.5" ry={isThinking ? 1.5 : 2.5} fill="#1f2937" />
          <ellipse cx="55" cy="44" rx="2.5" ry={isThinking ? 1.5 : 2.5} fill="#1f2937" />
          <circle cx="41.8" cy="43.2" r="0.8" fill="#ffffff" />
          <circle cx="55.8" cy="43.2" r="0.8" fill="#ffffff" />
          {/* Eyebrows */}
          <path
            d={isListening ? 'M35 37 Q41 34 45 37' : 'M35 38.5 Q41 37 45 38.5'}
            stroke="#1e1b4b"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d={isListening ? 'M51 37 Q55 34 61 37' : 'M51 38.5 Q55 37 61 38.5'}
            stroke="#1e1b4b"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
          />
          {/* Bindi */}
          {!isMale && <circle cx="48" cy="36.5" r="1.4" fill="#be123c" />}
          {/* Mouth: animated ellipse ONLY when SPEAKING */}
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
        className="mt-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/85"
      >
        {state === 'SPEAKING'
          ? t('ui.fakeCallSpeaking', 'Speaking')
          : state === 'LISTENING'
            ? t('ui.fakeCallListening', 'Listening')
            : state === 'THINKING'
              ? t('ui.fakeCallThinking', 'Thinking')
              : state === 'MUTED'
                ? t('ui.fakeCallMutedState', 'Mic Muted')
                : state === 'INCOMING'
                  ? t('ui.fakeCallRinging', 'Ringing')
                  : state === 'ENDED'
                    ? t('ui.fakeCallEnded', 'Call ended')
                    : t('ui.fakeCallConnected', 'Connected')}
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
  const { t, i18n } = useTranslation();
  const [answered, setAnswered] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [language, setLanguage] = useState<FakeCallLanguage>(() =>
    normalizeFakeCallLanguage(i18n.language),
  );
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [voiceProfile, setVoiceProfile] = useState<FakeCallVoiceProfile>(() => {
    try {
      const saved = localStorage.getItem('ws_fakecall_voice_gender');
      return getDefaultVoiceProfileForGender(saved === 'male' ? 'male' : 'female');
    } catch {
      return FAKE_CALL_VOICE_PROFILES[0]!;
    }
  });
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [turns, setTurns] = useState<FakeCallTurn[]>([]);
  const [avatarState, setAvatarState] = useState<FakeCallAvatarState>('IDLE');

  const ctxRef = useRef<FakeCallSessionContext>(
    createFakeCallContext(callerName, normalizeFakeCallLanguage(i18n.language)),
  );
  const silenceTimerRef = useRef<number | null>(null);
  const autoListenTimerRef = useRef<number | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const voiceHoldTimerRef = useRef<number | null>(null);
  const activeCallRef = useRef(false);
  const endedOnceRef = useRef(false);
  // Activation-edge tracking: a Fake Call session is initialized exactly once
  // when `visible` flips false -> true. Later prop/rerender changes (including
  // callerName) must never reset the session or end ringing mid-call.
  const prevVisibleRef = useRef(false);
  const endSessionRef = useRef<() => void>(() => undefined);
  const isMutedRef = useRef(false);
  const isTtsSpeakingRef = useRef(false);
  const lastHandledSpeechRef = useRef<{ text: string; at: number } | null>(null);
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
    if (voiceHoldTimerRef.current !== null) {
      window.clearTimeout(voiceHoldTimerRef.current);
      voiceHoldTimerRef.current = null;
    }
    cleanupListenersAndRec();
    setIsListening(false);
    setAvatarState('ENDED');
    sirenService.stopRingtone();
    void stopFakeCallAudio();
    if (!endedOnceRef.current) {
      endedOnceRef.current = true;
      onDecline();
    }
  }, [clearTimers, cleanupListenersAndRec, onDecline]);

  useEffect(() => {
    endSessionRef.current = endFakeCallSession;
  }, [endFakeCallSession]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    const wasVisible = prevVisibleRef.current;
    prevVisibleRef.current = visible;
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
    // Already initialized for this activation: ignore rerenders/prop churn so
    // ringing is never interrupted and the conversation context is not reset.
    if (wasVisible) return;
    endedOnceRef.current = false;
    isTtsSpeakingRef.current = false;
    lastHandledSpeechRef.current = null;
    const globalLang = normalizeFakeCallLanguage(i18n.language);
    setLanguage(globalLang);
    try {
      const savedGender = localStorage.getItem('ws_fakecall_voice_gender');
      setVoiceProfile(getDefaultVoiceProfileForGender(savedGender === 'male' ? 'male' : 'female'));
    } catch {
      // keep existing profile
    }
    setAvatarState('INCOMING');
    ctxRef.current = createFakeCallContext(callerName, globalLang);
  }, [visible, clearTimers, cleanupListenersAndRec]);

  useEffect(() => {
    const globalLang = normalizeFakeCallLanguage(i18n.language);
    setLanguage(globalLang);
    if (visible) {
      ctxRef.current = { ...ctxRef.current, language: globalLang };
    }
  }, [i18n.language, visible]);

  useEffect(() => {
    if (visible) {
      ctxRef.current = { ...ctxRef.current, language };
    }
  }, [visible, language]);

  useEffect(() => {
    if (!visible) return;
    // React only to an SOS suppression that *starts* during this call.
    // A synchronous isSuppressed() check here previously terminated ringing
    // whenever this effect re-ran while a stale suppression flag from an
    // earlier SOS was still set. Stale flags are cleared when scheduling
    // (App) and when an SOS completes.
    const unsub = sosAudioSuppressor.subscribe((suppressed) => {
      if (suppressed) {
        endSessionRef.current();
      }
    });
    const handleVisibility = (): void => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        clearTimers();
        cleanupListenersAndRec();
        setIsListening(false);
        sirenService.stopRingtone();
        void stopFakeCallAudio();
        if (activeCallRef.current) {
          setAvatarState(isMutedRef.current ? 'MUTED' : 'ANSWERED');
        }
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }
    return () => {
      unsub();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [visible, endFakeCallSession, clearTimers, cleanupListenersAndRec, isMuted]);

  useEffect(() => {
    if (!visible || !answered || !isAndroidNativeApp()) return;
    let active = true;
    let handle: { remove: () => Promise<void> } | null = null;
    void SurakshakNative.addListener('onTtsState', (ev) => {
      if (!active || !activeCallRef.current) return;
      if (ev.state === 'speaking' && !isMuted && !sosAudioSuppressor.isSuppressed()) {
        isTtsSpeakingRef.current = true;
        setAvatarState('SPEAKING');
      } else if (ev.state === 'done' || ev.state === 'error') {
        isTtsSpeakingRef.current = false;
        if (speakTimerRef.current !== null) {
          window.clearTimeout(speakTimerRef.current);
          speakTimerRef.current = null;
        }
        setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
        // Do NOT call scheduleAutoListen here - the fallback timer in pushCallerTurn handles it
        // This prevents duplicate turn processing from native + web TTS race
      }
    }).then((h) => {
      if (!active) {
        void h.remove().catch(() => undefined);
      } else {
        handle = h;
      }
    });
    return () => {
      active = false;
      if (handle) {
        void handle.remove().catch(() => undefined);
      }
    };
  }, [visible, answered, isMuted]);

  useEffect(() => {
    if (!visible || !answered) return;
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [visible, answered]);

  const startListeningRef = useRef<() => Promise<void>>(async () => undefined);
  // Single-flight guard: prevent concurrent turn processing from multiple TTS callbacks
  const turnProcessingRef = useRef(false);

  const scheduleAutoListen = useCallback((sessionId: string, delayMs = 350) => {
    if (!activeCallRef.current || isMuted || sosAudioSuppressor.isSuppressed()) return;
    if (turnProcessingRef.current) return;
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
    }
    autoListenTimerRef.current = window.setTimeout(() => {
      autoListenTimerRef.current = null;
      if (activeCallRef.current && !isTtsSpeakingRef.current && !turnProcessingRef.current && ctxRef.current.sessionId === sessionId) {
        void startListeningRef.current();
      }
    }, delayMs);
  }, [isMuted]);

  const pushCallerTurn = useCallback(
    async (
      userText: string | null,
      options?: { isSilenceTimeout?: boolean; isOffline?: boolean },
    ) => {
      if (!activeCallRef.current) return;
      if (turnProcessingRef.current) return;
      turnProcessingRef.current = true;
      try {
        const sessionId = ctxRef.current.sessionId;
        setAvatarState('THINKING');

        const { line, nextContext } =
          userText !== null && !options?.isSilenceTimeout && !options?.isOffline
            ? await requestOnlineFakeCallReply(ctxRef.current, userText, voiceProfile.gender)
            : generateNextCallerResponse(ctxRef.current, userText, options);
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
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

        if (!isMuted && !sosAudioSuppressor.isSuppressed()) {
          isTtsSpeakingRef.current = true;
          const res = await speakFakeCallLine(
            line,
            nextContext.language,
            isMuted,
            voiceProfile,
            {
              onStart: () => {
                if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
                isTtsSpeakingRef.current = true;
                setAvatarState('SPEAKING');
              },
              onEnd: () => {
                if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
                isTtsSpeakingRef.current = false;
                if (speakTimerRef.current !== null) {
                  window.clearTimeout(speakTimerRef.current);
                  speakTimerRef.current = null;
                }
                setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
                // Do NOT call scheduleAutoListen here - the native TTS listener or fallback timer will handle it
              },
            },
          );
          if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
          if (res.spoken) {
            setAvatarState('SPEAKING');
            if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
            speakTimerRef.current = window.setTimeout(() => {
              if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
              isTtsSpeakingRef.current = false;
              setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
              scheduleAutoListen(sessionId, 350);
            }, Math.max(4500, line.length * 95));
          } else {
            isTtsSpeakingRef.current = false;
            setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
            if (res.error) {
              setStatusNote(`${res.error} (showing on-screen dialogue)`);
            }
            scheduleAutoListen(sessionId, 1200);
          }
        } else {
          isTtsSpeakingRef.current = false;
          setAvatarState(isMuted ? 'MUTED' : 'ANSWERED');
        }
      } finally {
        turnProcessingRef.current = false;
      }
    },
    [isMuted, voiceProfile, scheduleAutoListen],
  );

  const handleUserSpeech = useCallback(
    (spokenText: string) => {
      if (!activeCallRef.current || isTtsSpeakingRef.current) return;
      const normalized = spokenText.trim();
      if (!normalized) return;
      const now = Date.now();
      const prev = lastHandledSpeechRef.current;
      if (prev && prev.text === normalized.toLowerCase() && now - prev.at < 1500) {
        return;
      }
      lastHandledSpeechRef.current = { text: normalized.toLowerCase(), at: now };
      clearTimers();
      cleanupListenersAndRec();
      setIsListening(false);
      setTurns((prevTurns) => [
        ...prevTurns,
        {
          id: `user_${now}`,
          speaker: 'user',
          text: normalized,
          timestamp: now,
        },
      ]);
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      void pushCallerTurn(normalized, { isOffline });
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
    if (!last || !activeCallRef.current || isMuted || sosAudioSuppressor.isSuppressed()) return;
    const sessionId = ctxRef.current.sessionId;
    clearTimers();
    cleanupListenersAndRec();
    setIsListening(false);
    isTtsSpeakingRef.current = true;
    void speakFakeCallLine(last, language, isMuted, voiceProfile, {
      onStart: () => {
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
        isTtsSpeakingRef.current = true;
        setAvatarState('SPEAKING');
      },
      onEnd: () => {
        if (!activeCallRef.current || ctxRef.current.sessionId !== sessionId) return;
        isTtsSpeakingRef.current = false;
        setAvatarState('ANSWERED');
        scheduleAutoListen(sessionId, 350);
      },
    });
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
          {t('ui.fakeCallSimulatedBadge', 'Simulated Safety Call • Not a Real Call')}
        </span>
        <p className="mt-2 text-xs font-medium uppercase tracking-widest text-emerald-400">
          {answered ? t('emergency.inCall') : t('emergency.incomingCall')}
        </p>
        <FakeCallFemaleAvatar state={avatarState} callerName={callerName} gender={voiceProfile.gender} />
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
                  {turn.speaker === 'caller' ? callerName : t('ui.fakeCallYou', 'You')}:{' '}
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
              {isMuted ? t('ui.fakeCallMutedBtn', 'Muted') : t('ui.fakeCallMute', 'Mute')}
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
              {t('ui.fakeCallSpeaker', 'Speaker')}
            </button>

            <button
              type="button"
              onClick={handleRepeat}
              className="flex flex-col items-center gap-1 rounded-xl bg-white/10 py-2.5 text-white cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              {t('ui.fakeCallRepeat', 'Repeat')}
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="flex flex-col items-center justify-center gap-1 rounded-xl bg-white/10 py-2.5 font-bold text-white cursor-pointer"
            >
              {language === 'en' ? 'EN' : language === 'te' ? 'తెలుగు' : language === 'hi' ? 'हिन्दी' : 'मराठी'}
              <span className="text-[10px] font-normal opacity-75">{t('ui.langShort')}</span>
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
                {t('ui.fakeCallVoiceLabel', 'Voice')}: {voiceProfile.label}
              </span>
              <span className="block text-[10px] text-white/70">
                {t('ui.fakeCallVoiceHint', 'Long-press (0.6s) to switch voice')} •{' '}
                {isListening
                  ? t('ui.fakeCallListeningAuto', 'Listening automatically…')
                  : t('ui.fakeCallAutoListeningActive', 'Auto-listening active')}
              </span>
            </button>
            <button
              type="button"
              data-testid="fakecall-gender-btn"
              onClick={() => {
                const nextGender: FakeCallVoiceGender =
                  voiceProfile.gender === 'female' ? 'male' : 'female';
                setVoiceProfile(getDefaultVoiceProfileForGender(nextGender));
                try {
                  localStorage.setItem('ws_fakecall_voice_gender', nextGender);
                } catch {
                  // ignore storage errors
                }
              }}
              className="rounded-xl bg-white/15 px-3 py-3 text-xs font-semibold text-white cursor-pointer"
            >
              {voiceProfile.gender === 'female'
                ? t('ui.fakeCallFemaleVoice', 'Female')
                : t('ui.fakeCallMaleVoice', 'Male')}
            </button>
            <button
              type="button"
              onClick={() =>
                handleUserSpeech(
                  language === 'te'
                    ? 'నేను మెయిన్ రోడ్ దగ్గర నడుస్తున్నాను'
                    : language === 'hi'
                      ? 'मैं मुख्य सड़क के पास चल रही हूँ'
                      : language === 'mr'
                        ? 'मी मुख्य रस्त्याजवळ चालत आहे'
                        : 'I am walking near the main road',
                )
              }
              className="rounded-xl bg-white/15 px-3 py-3 text-xs font-semibold text-white cursor-pointer"
            >
              {t('ui.quickReply')}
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
