import i18n from '@/i18n';
import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';
import {
  useVoiceNotificationStore,
  type VoiceCategory,
} from '@/stores/voice-notification.store';
import type { Language } from '@/types/user.types';

export type VoicePriority = 'critical' | 'high' | 'normal' | 'low';

export interface VoiceAnnouncementRequest {
  dedupeKey: string;
  category: VoiceCategory;
  priority: VoicePriority;
  text: string;
  language?: Language;
  cooldownMs?: number;
  bypassDedupe?: boolean;
}

interface QueuedAnnouncement {
  id: string;
  dedupeKey: string;
  category: VoiceCategory;
  priority: VoicePriority;
  text: string;
  language: Language;
}

const PRIORITY_RANK: Record<VoicePriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

const LANG_BCP47: Record<Language, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

export type VoiceEventKey =
  | 'sos_activated'
  | 'sos_dialer_handoff'
  | 'sos_failed'
  | 'journey_started'
  | 'journey_updated'
  | 'journey_stationary_alert'
  | 'journey_user_safe'
  | 'journey_ended'
  | 'unsafe_zone_warning'
  | 'recording_started'
  | 'recording_stopped'
  | 'battery_low'
  | 'permission_revoked'
  | 'test_voice';

const VOICE_SCRIPTS: Record<Language, Record<VoiceEventKey, string>> = {
  te: {
    sos_activated: 'మీ SOS అలర్ట్ యాక్టివేట్ అయింది. దయచేసి సురక్షితమైన ప్రదేశానికి వెళ్లండి.',
    sos_dialer_handoff: 'అత్యవసర కాల్ కోసం ఫోన్ డయలర్ తెరవబడుతోంది. దయచేసి కాల్ బటన్ నొక్కండి.',
    sos_failed: 'అత్యవసర అలర్ట్ ప్రారంభించలేకపోయాము. దయచేసి వెంటనే 112కు కాల్ చేయండి.',
    journey_started: 'సేఫ్ జర్నీ మానిటరింగ్ ప్రారంభమైంది. మీ ప్రయాణం సురక్షితంగా ఉండాలని కోరుకుంటున్నాము.',
    journey_updated: 'మీ సేఫ్ జర్నీ గమ్యస్థానం లేదా సమయం అప్‌డేట్ చేయబడింది.',
    journey_stationary_alert: 'మీరు ఐదు నిమిషాలుగా ఒకే చోట ఉన్నారు. మీరు సురక్షితంగా ఉన్నారా? దయచేసి నిర్ధారించండి.',
    journey_user_safe: 'మీరు సురక్షితంగా ఉన్నారని నమోదు చేయబడింది. ధన్యవాదాలు.',
    journey_ended: 'సేఫ్ జర్నీ మానిటరింగ్ ముగిసింది.',
    unsafe_zone_warning:
      'హెచ్చరిక: మీరు నివేదించబడిన అసురక్షిత ప్రాంతానికి సమీపంలో ఉన్నారు. ఈ సమాచారం పాతది లేదా ధృవీకరించబడనిది కావచ్చు. సమీప సహాయ కేంద్రాలను చూడండి.',
    recording_started: 'ఆడియో సాక్ష్య రికార్డింగ్ ప్రారంభమైంది.',
    recording_stopped: 'ఆడియో రికార్డింగ్ ఆపివేయబడి, సురక్షితంగా సేవ్ చేయబడింది.',
    battery_low: 'హెచ్చరిక: మీ ఫోన్ బ్యాటరీ 20 శాతం కంటే తక్కువగా ఉంది.',
    permission_revoked: 'భద్రతా ఫీచర్లకు అవసరమైన అనుమతి నిలిపివేయబడింది. దయచేసి సెట్టింగ్‌లను తనిఖీ చేయండి.',
    test_voice: 'సురక్షక్ వాయిస్ నోటిఫికేషన్లు సరిగ్గా పనిచేస్తున్నాయి.',
  },
  en: {
    sos_activated: 'Your SOS alert is activated. Please move to a safe location.',
    sos_dialer_handoff: 'Opening your phone dialer for emergency assistance. Please tap call to connect.',
    sos_failed: 'Emergency action could not be started. Please call 112 immediately.',
    journey_started: 'Safe Journey monitoring has started. Stay safe.',
    journey_updated: 'Your Safe Journey destination or duration has been updated.',
    journey_stationary_alert: 'You have been stationary for five minutes. Please confirm if you are safe.',
    journey_user_safe: 'Thank you. Your status has been marked as safe.',
    journey_ended: 'Safe Journey monitoring has ended.',
    unsafe_zone_warning:
      'Caution: You are near a reported unsafe zone. This report may be unverified or outdated. Review nearby help locations if needed.',
    recording_started: 'Audio evidence recording has started.',
    recording_stopped: 'Audio recording stopped and saved locally.',
    battery_low: 'Warning: Your phone battery is below 20 percent.',
    permission_revoked: 'A permission required for active safety monitoring is disabled. Please check settings.',
    test_voice: 'Surakshak voice notifications are working properly.',
  },
  hi: {
    sos_activated: 'आपका SOS अलर्ट सक्रिय हो गया है। कृपया सुरक्षित स्थान पर जाएं।',
    sos_dialer_handoff: 'आपातकालीन सहायता के लिए फ़ोन डायलर खोला जा रहा है। कृपया कॉल बटन दबाएं।',
    sos_failed: 'आपातकालीन अलर्ट शुरू नहीं हो सका। कृपया तुरंत 112 पर कॉल करें।',
    journey_started: 'सेफ जर्नी मॉनिटरिंग शुरू हो गई है।',
    journey_updated: 'आपकी सेफ जर्नी का गंतव्य या समय अपडेट किया गया है।',
    journey_stationary_alert: 'आप पाँच मिनट से एक ही स्थान पर रुकी हुई हैं। कृपया पुष्टि करें कि आप सुरक्षित हैं।',
    journey_user_safe: 'धन्यवाद। आपकी स्थिति सुरक्षित दर्ज कर ली गई है।',
    journey_ended: 'सेफ जर्नी मॉनिटरिंग समाप्त हो गई है।',
    unsafe_zone_warning:
      'चेतावनी: आप एक रिपोर्ट किए गए असुरक्षित क्षेत्र के पास हैं। यह जानकारी पुरानी या असत्यापित हो सकती है। नज़दीकी सहायता केंद्र देखें।',
    recording_started: 'ऑडियो साक्ष्य रिकॉर्डिंग शुरू हो गई है।',
    recording_stopped: 'ऑडियो रिकॉर्डिंग रोक दी गई है और सुरक्षित सहेजी गई है।',
    battery_low: 'चेतावनी: आपके फ़ोन की बैटरी 20 प्रतिशत से कम है।',
    permission_revoked: 'सक्रिय सुरक्षा सुविधा के लिए आवश्यक अनुमति बंद है। कृपया सेटिंग्स जांचें।',
    test_voice: 'सुरक्षक वॉइस नोटिफिकेशन सही से काम कर रहे हैं।',
  },
  mr: {
    sos_activated: 'तुमचा SOS अलर्ट सक्रिय झाला आहे. कृपया सुरक्षित ठिकाणी जा.',
    sos_dialer_handoff: 'आपत्कालीन मदतीसाठी फोन डायलर उघडत आहे. कृपया कॉल बटण दाबा.',
    sos_failed: 'आपत्कालीन अलर्ट सुरू होऊ शकला नाही. कृपया तात्काळ 112 वर कॉल करा.',
    journey_started: 'सेफ जर्नी मॉनिटरिंग सुरू झाले आहे.',
    journey_updated: 'तुमच्या सेफ जर्नीचे गंतव्य किंवा वेळ अपडेट केले आहे.',
    journey_stationary_alert: 'तुम्ही पाच मिनिटांपासून एकाच ठिकाणी थांबल्या आहात. कृपया तुम्ही सुरक्षित आहात का ते कळवा.',
    journey_user_safe: 'धन्यवाद. तुमची स्थिती सुरक्षित म्हणून नोंदवली आहे.',
    journey_ended: 'सेफ जर्नी मॉनिटरिंग समाप्त झाले आहे.',
    unsafe_zone_warning:
      'सावधान: तुम्ही नोंदवलेल्या असुरक्षित क्षेत्राजवळ आहात. ही माहिती जुनी किंवा अपुष्ट असू शकते. जवळची मदत केंद्रे पहा.',
    recording_started: 'ऑडिओ पुरावा रेकॉर्डिंग सुरू झाले आहे.',
    recording_stopped: 'ऑडिओ रेकॉर्डिंग थांबवले आहे आणि सुरक्षित जतन केले आहे.',
    battery_low: 'सावधान: तुमच्या फोनची बॅटरी 20 टक्क्यांपेक्षा कमी आहे.',
    permission_revoked: 'सक्रिय सुरक्षा वैशिष्ट्यासाठी आवश्यक परवानगी बंद आहे. कृपया सेटिंग्ज तपासा.',
    test_voice: 'सुरक्षक व्हॉइस नोटिफिकेशन्स योग्यरित्या काम करत आहेत.',
  },
};

export interface TtsAvailabilityResult {
  available: boolean;
  initialized: boolean;
  languages: Record<Language, boolean>;
  voiceCount: number;
  voices: string[];
  source: 'android_tts' | 'web_speech' | 'unavailable';
}

class VoiceNotificationService {
  private queue: QueuedAnnouncement[] = [];
  private dedupeTimestamps = new Map<string, number>();
  private isProcessing = false;
  private nativeListenerAttached = false;
  private nativeRemoveListener: (() => Promise<void>) | null = null;
  private lifecycleAttached = false;

  constructor() {
    sosAudioSuppressor.registerStopHandler(() => {
      this.queue = [];
      this.isProcessing = false;
      void this.stopAll();
    });
  }

  resolveLanguage(explicit?: Language): Language {
    if (explicit) return explicit;
    const pref = useVoiceNotificationStore.getState().language;
    if (pref !== 'auto') return pref;
    const current = i18n.language as Language;
    if (current === 'te' || current === 'hi' || current === 'mr' || current === 'en') {
      return current;
    }
    return 'en';
  }

  getScript(event: VoiceEventKey, language?: Language): string {
    const lang = this.resolveLanguage(language);
    return VOICE_SCRIPTS[lang]?.[event] ?? VOICE_SCRIPTS.en[event];
  }

  async checkAvailability(): Promise<TtsAvailabilityResult> {
    if (isAndroidNativeApp()) {
      try {
        const res = await SurakshakNative.checkTtsAvailability();
        useVoiceNotificationStore.getState().setRuntimeState({
          ttsAvailable: res.available,
          lastError: res.available ? null : 'Android TTS engine unavailable',
        });
        return {
          available: res.available,
          initialized: res.initialized,
          languages: res.languages,
          voiceCount: res.voiceCount,
          voices: [],
          source: res.available ? 'android_tts' : 'unavailable',
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'TTS check failed';
        useVoiceNotificationStore.getState().setRuntimeState({
          ttsAvailable: false,
          lastError: msg,
        });
        return {
          available: false,
          initialized: false,
          languages: { en: false, te: false, hi: false, mr: false },
          voiceCount: 0,
          voices: [],
          source: 'unavailable',
        };
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const hasLang = (prefix: string) =>
        voices.length === 0 || voices.some((v) => v.lang.toLowerCase().startsWith(prefix));
      useVoiceNotificationStore.getState().setRuntimeState({
        ttsAvailable: true,
        lastError: null,
      });
      return {
        available: true,
        initialized: true,
        languages: {
          en: hasLang('en'),
          te: hasLang('te'),
          hi: hasLang('hi'),
          mr: hasLang('mr'),
        },
        voiceCount: voices.length,
        voices: voices.map((v) => `${v.name} (${v.lang})`),
        source: 'web_speech',
      };
    }

    useVoiceNotificationStore.getState().setRuntimeState({
      ttsAvailable: false,
      lastError: 'Speech synthesis not supported in this environment',
    });
    return {
      available: false,
      initialized: false,
      languages: { en: false, te: false, hi: false, mr: false },
      voiceCount: 0,
      voices: [],
      source: 'unavailable',
    };
  }

  announceEvent(
    event: VoiceEventKey,
    options: {
      dedupeKey: string;
      category: VoiceCategory;
      priority: VoicePriority;
      language?: Language;
      cooldownMs?: number;
      bypassDedupe?: boolean;
      customText?: string;
    },
  ): { queued: boolean; reason?: string } {
    const lang = this.resolveLanguage(options.language);
    const text = options.customText ?? this.getScript(event, lang);
    return this.announce({
      dedupeKey: options.dedupeKey,
      category: options.category,
      priority: options.priority,
      text,
      language: lang,
      cooldownMs: options.cooldownMs,
      bypassDedupe: options.bypassDedupe,
    });
  }

  announce(req: VoiceAnnouncementRequest, nowMs = Date.now()): { queued: boolean; reason?: string } {
    if (sosAudioSuppressor.isSuppressed()) {
      return { queued: false, reason: 'sos_audio_suppressed' };
    }
    const store = useVoiceNotificationStore.getState();
    const lang = this.resolveLanguage(req.language);

    if (!store.enabled) {
      store.appendLog({
        id: `vlog_${nowMs}`,
        dedupeKey: req.dedupeKey,
        category: req.category,
        priority: req.priority,
        language: lang,
        text: req.text,
        timestamp: nowMs,
        status: 'skipped_disabled',
      });
      return { queued: false, reason: 'voice_disabled' };
    }

    if (!store.categories[req.category]) {
      store.appendLog({
        id: `vlog_${nowMs}`,
        dedupeKey: req.dedupeKey,
        category: req.category,
        priority: req.priority,
        language: lang,
        text: req.text,
        timestamp: nowMs,
        status: 'skipped_disabled',
      });
      return { queued: false, reason: 'category_disabled' };
    }

    const allowMutedOverride = req.priority === 'critical' && store.emergencyOverrideWhenMuted;
    if (store.muted && !allowMutedOverride) {
      store.appendLog({
        id: `vlog_${nowMs}`,
        dedupeKey: req.dedupeKey,
        category: req.category,
        priority: req.priority,
        language: lang,
        text: req.text,
        timestamp: nowMs,
        status: 'skipped_muted',
      });
      return { queued: false, reason: 'muted' };
    }

    const cooldown = req.cooldownMs ?? 60_000;
    if (!req.bypassDedupe) {
      const lastSeen = this.dedupeTimestamps.get(req.dedupeKey);
      if (lastSeen !== undefined && nowMs - lastSeen < cooldown) {
        store.appendLog({
          id: `vlog_${nowMs}`,
          dedupeKey: req.dedupeKey,
          category: req.category,
          priority: req.priority,
          language: lang,
          text: req.text,
          timestamp: nowMs,
          status: 'skipped_dedupe',
        });
        return { queued: false, reason: 'deduplicated' };
      }
      if (this.queue.some((q) => q.dedupeKey === req.dedupeKey)) {
        return { queued: false, reason: 'already_queued' };
      }
    }

    this.dedupeTimestamps.set(req.dedupeKey, nowMs);

    const item: QueuedAnnouncement = {
      id: `utt_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      dedupeKey: req.dedupeKey,
      category: req.category,
      priority: req.priority,
      text: req.text,
      language: lang,
    };

    if (req.priority === 'critical') {
      // Emergency announcements preempt lower-priority items
      this.queue = [item, ...this.queue.filter((q) => q.priority === 'critical')].slice(0, 5);
      void this.flushAndSpeakImmediate(item);
    } else {
      this.queue.push(item);
      this.queue.sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]);
      this.queue = this.queue.slice(0, 6);
      void this.processQueue();
    }

    store.appendLog({
      id: item.id,
      dedupeKey: req.dedupeKey,
      category: req.category,
      priority: req.priority,
      language: lang,
      text: req.text,
      timestamp: nowMs,
      status: 'queued',
    });

    return { queued: true };
  }

  private async flushAndSpeakImmediate(item: QueuedAnnouncement): Promise<void> {
    this.attachLifecycle();
    this.isProcessing = true;
    // Remove this item from queue head if present
    this.queue = this.queue.filter((q) => q.id !== item.id);
    await this.speakItem(item, 'flush');
    this.isProcessing = false;
    if (this.queue.length > 0) {
      void this.processQueue();
    }
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing) return;
    this.attachLifecycle();
    this.isProcessing = true;

    try {
      while (this.queue.length > 0) {
        const next = this.queue.shift();
        if (!next) break;
        await this.speakItem(next, 'add');
      }
    } finally {
      this.isProcessing = false;
    }
  }

  private async speakItem(item: QueuedAnnouncement, queueMode: 'flush' | 'add'): Promise<void> {
    const store = useVoiceNotificationStore.getState();
    store.setRuntimeState({ isSpeaking: true, lastError: null });

    try {
      if (isAndroidNativeApp()) {
        await this.ensureNativeListener();
        await SurakshakNative.speakText({
          text: item.text,
          lang: item.language,
          rate: store.speechRate,
          volume: store.volume,
          queueMode,
          utteranceId: item.id,
        });
        store.setRuntimeState({ ttsAvailable: true, isSpeaking: false });
        return;
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        if (queueMode === 'flush') {
          window.speechSynthesis.cancel();
        }
        await new Promise<void>((resolve) => {
          const utterance = new SpeechSynthesisUtterance(item.text);
          utterance.lang = LANG_BCP47[item.language];
          utterance.rate = store.speechRate;
          utterance.volume = store.volume;

          if (store.selectedVoice) {
            const match = window.speechSynthesis
              .getVoices?.()
              .find((v) => v.name === store.selectedVoice);
            if (match) utterance.voice = match;
          }

          let settled = false;
          const finish = () => {
            if (!settled) {
              settled = true;
              resolve();
            }
          };
          utterance.onend = finish;
          utterance.onerror = finish;
          window.speechSynthesis.speak(utterance);
          // Safety timeout in headless/jsdom environments where onend never fires
          window.setTimeout(finish, 2500);
        });
        store.setRuntimeState({ ttsAvailable: true, isSpeaking: false });
        return;
      }

      store.setRuntimeState({ ttsAvailable: false, isSpeaking: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TTS playback failed';
      store.setRuntimeState({ isSpeaking: false, lastError: msg });
      store.appendLog({
        id: `${item.id}_err`,
        dedupeKey: item.dedupeKey,
        category: item.category,
        priority: item.priority,
        language: item.language,
        text: item.text,
        timestamp: Date.now(),
        status: 'error',
        error: msg,
      });
    }
  }

  async stopAll(): Promise<void> {
    this.queue = [];
    this.isProcessing = false;
    useVoiceNotificationStore.getState().setRuntimeState({ isSpeaking: false });
    try {
      if (isAndroidNativeApp()) {
        await SurakshakNative.stopSpeaking();
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore stop errors
    }
  }

  getQueueSnapshot(): QueuedAnnouncement[] {
    return [...this.queue];
  }

  clearDedupeHistory(): void {
    this.dedupeTimestamps.clear();
  }

  private async ensureNativeListener(): Promise<void> {
    if (this.nativeListenerAttached || !isAndroidNativeApp()) return;
    this.nativeListenerAttached = true;
    try {
      const handle = await SurakshakNative.addListener('onTtsState', (ev) => {
        if (ev.state === 'speaking') {
          useVoiceNotificationStore.getState().setRuntimeState({ isSpeaking: true });
        } else if (ev.state === 'done') {
          useVoiceNotificationStore.getState().setRuntimeState({ isSpeaking: false });
        } else if (ev.state === 'error') {
          useVoiceNotificationStore
            .getState()
            .setRuntimeState({ isSpeaking: false, lastError: 'Android TTS utterance error' });
        }
      });
      this.nativeRemoveListener = () => handle.remove();
    } catch {
      this.nativeListenerAttached = false;
    }
  }

  private attachLifecycle(): void {
    if (this.lifecycleAttached || typeof document === 'undefined') return;
    this.lifecycleAttached = true;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      const store = useVoiceNotificationStore.getState();
      if (store.muted && !store.emergencyOverrideWhenMuted) {
        void this.stopAll();
      }
    }
  };

  async dispose(): Promise<void> {
    await this.stopAll();
    if (this.nativeRemoveListener) {
      await this.nativeRemoveListener();
      this.nativeRemoveListener = null;
      this.nativeListenerAttached = false;
    }
    if (this.lifecycleAttached && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.lifecycleAttached = false;
    }
  }
}

export const voiceNotificationService = new VoiceNotificationService();
