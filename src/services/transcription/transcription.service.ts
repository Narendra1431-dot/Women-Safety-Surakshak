import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import type { VoiceTranscription } from '@/types/emergency.types';

export type TranscriptionLanguage = 'en' | 'te' | 'hi' | 'mr' | 'auto';

export interface TranscriptionResult {
  transcript: string;
  language: TranscriptionLanguage;
  confidence: number;
  isFinal: boolean;
}

export interface TranscriptionCallbacks {
  onPartialResult?: (result: TranscriptionResult) => void;
  onFinalResult?: (result: TranscriptionResult) => void;
  onError?: (error: string) => void;
  onStart?: () => void;
  onEnd?: () => void;
}

const LANGUAGE_MAP: Record<TranscriptionLanguage, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  auto: 'en-IN',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type BrowserSpeechRecognition = any;

class TranscriptionService {
  private recognition: BrowserSpeechRecognition | null = null;
  private isAndroidNative = false;
  private nativeListenerAttached = false;
  private callbacks: TranscriptionCallbacks = {};
  private currentLanguage: TranscriptionLanguage = 'en';
  private isListening = false;

  constructor() {
    this.isAndroidNative = isAndroidNativeApp();
    if (!this.isAndroidNative && typeof window !== 'undefined') {
      this.initWebSpeechRecognition();
    }
  }

  private initWebSpeechRecognition(): void {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      console.warn('Web Speech Recognition API not available');
      return;
    }

    this.recognition = new SpeechRecognitionCtor();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = LANGUAGE_MAP[this.currentLanguage];

    this.recognition.onstart = () => {
      this.isListening = true;
      this.callbacks.onStart?.();
    };

    this.recognition.onend = () => {
      this.isListening = false;
      this.callbacks.onEnd?.();
    };

    this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      const errorMsg = this.mapWebSpeechError(event.error);
      this.callbacks.onError?.(errorMsg);
    };

    this.recognition.onresult = (event: SpeechRecognitionEvent) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0].transcript;
        if (result.isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }

      if (interimTranscript) {
        this.callbacks.onPartialResult?.({
          transcript: interimTranscript,
          language: this.currentLanguage,
          confidence: 0.5,
          isFinal: false,
        });
      }

      if (finalTranscript) {
        this.callbacks.onFinalResult?.({
          transcript: finalTranscript.trim(),
          language: this.currentLanguage,
          confidence: 0.9,
          isFinal: true,
        });
      }
    };
  }

  private mapWebSpeechError(error: string): string {
    switch (error) {
      case 'no-speech':
        return 'No speech detected. Please try again.';
      case 'aborted':
        return 'Speech recognition was aborted.';
      case 'audio-capture':
        return 'Audio capture failed. Check microphone permissions.';
      case 'network':
        return 'Network error. Online speech recognition requires internet connection.';
      case 'not-allowed':
        return 'Microphone permission denied. Please enable in settings.';
      case 'service-not-allowed':
        return 'Speech recognition service not allowed.';
      case 'bad-grammar':
        return 'Grammar error in recognition.';
      case 'language-not-supported':
        return 'Selected language not supported for speech recognition.';
      default:
        return `Speech recognition error: ${error}`;
    }
  }

  setLanguage(language: TranscriptionLanguage): void {
    this.currentLanguage = language;
    if (this.recognition) {
      this.recognition.lang = LANGUAGE_MAP[language];
    }
  }

  getLanguage(): TranscriptionLanguage {
    return this.currentLanguage;
  }

  async startListening(callbacks: TranscriptionCallbacks): Promise<boolean> {
    this.callbacks = callbacks;

    if (this.isAndroidNative) {
      return this.startNativeListening();
    }

    if (!this.recognition) {
      this.callbacks.onError?.('Speech recognition not available on this platform.');
      return false;
    }

    if (this.isListening) {
      return true;
    }

    try {
      const hasPerm = await this.checkMicrophonePermission();
      if (!hasPerm) {
        this.callbacks.onError?.('Microphone permission denied. Please enable in settings.');
        return false;
      }

      this.recognition.lang = LANGUAGE_MAP[this.currentLanguage];
      this.recognition.start();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start speech recognition';
      this.callbacks.onError?.(msg);
      return false;
    }
  }

  async stopListening(): Promise<void> {
    if (this.isAndroidNative) {
      await this.stopNativeListening();
      return;
    }

    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.isListening = false;
  }

  private async checkMicrophonePermission(): Promise<boolean> {
    if (this.isAndroidNative) {
      try {
        const res = await SurakshakNative.getPermissionStatus();
        return res.microphone === true;
      } catch {
        return false;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        return res.state === 'granted';
      } catch {
        // Fallback
      }
    }

    return typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';
  }

  private async startNativeListening(): Promise<boolean> {
    if (!this.isAndroidNative) return false;

    try {
      const hasPerm = await SurakshakNative.requestMicrophonePermission();
      if (!hasPerm) {
        this.callbacks.onError?.('Microphone permission denied.');
        return false;
      }

      if (!this.nativeListenerAttached) {
        this.nativeListenerAttached = true;
        await SurakshakNative.addListener('onSpeechRecognitionResult', (event: {
          transcript: string;
          isFinal: boolean;
          confidence: number;
          language: string;
        }) => {
          const result: TranscriptionResult = {
            transcript: event.transcript,
            language: event.language as TranscriptionLanguage,
            confidence: event.confidence,
            isFinal: event.isFinal,
          };
          if (event.isFinal) {
            this.callbacks.onFinalResult?.(result);
          } else {
            this.callbacks.onPartialResult?.(result);
          }
        });
        await SurakshakNative.addListener('onSpeechRecognitionError', (event: { error: string }) => {
          this.callbacks.onError?.(event.error);
        });
        await SurakshakNative.addListener('onSpeechRecognitionStart', () => {
          this.callbacks.onStart?.();
        });
        await SurakshakNative.addListener('onSpeechRecognitionEnd', () => {
          this.isListening = false;
          this.callbacks.onEnd?.();
        });
      }

      const res = await SurakshakNative.startSpeechRecognition({
        language: LANGUAGE_MAP[this.currentLanguage],
        continuous: true,
        interimResults: true,
      });

      if (!res.started) {
        this.callbacks.onError?.(res.error ?? 'Failed to start native speech recognition');
        return false;
      }

      this.isListening = true;
      this.callbacks.onStart?.();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Native speech recognition failed';
      this.callbacks.onError?.(msg);
      return false;
    }
  }

  private async stopNativeListening(): Promise<void> {
    if (!this.isAndroidNative) return;

    try {
      await SurakshakNative.stopSpeechRecognition();
    } catch {
      // Ignore
    }
    this.isListening = false;
  }

  isActive(): boolean {
    return this.isListening;
  }

  async transcribeAudioFile(audioPath: string, language: TranscriptionLanguage): Promise<TranscriptionResult | null> {
    if (this.isAndroidNative) {
      try {
        const res = await SurakshakNative.transcribeAudioFile({
          localPath: audioPath,
          language: LANGUAGE_MAP[language],
        });
        if (res.transcript) {
          return {
            transcript: res.transcript,
            language,
            confidence: res.confidence ?? 0.8,
            isFinal: true,
          };
        }
      } catch {
        // Fall through to web implementation
      }
    }

    // Web implementation would require uploading to a transcription service
    // For now, return null to indicate unavailable
    return null;
  }
}

export const transcriptionService = new TranscriptionService();