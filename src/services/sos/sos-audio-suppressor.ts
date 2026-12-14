import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';

type SuppressionListener = (suppressed: boolean, incidentId: string | null) => void;

class SosAudioSuppressor {
  private suppressed = false;
  private activeIncidentId: string | null = null;
  private listeners = new Set<SuppressionListener>();
  private stopHandlers = new Set<() => void>();

  isSuppressed(): boolean {
    return this.suppressed;
  }

  getActiveIncidentId(): string | null {
    return this.activeIncidentId;
  }

  registerStopHandler(handler: () => void): () => void {
    this.stopHandlers.add(handler);
    return () => {
      this.stopHandlers.delete(handler);
    };
  }

  subscribe(listener: SuppressionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  activate(incidentId: string | null = null): void {
    this.suppressed = true;
    this.activeIncidentId = incidentId;

    for (const stop of this.stopHandlers) {
      try {
        stop();
      } catch {
        // ignore handler cleanup errors
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }

    if (isAndroidNativeApp()) {
      void SurakshakNative.stopSpeaking().catch(() => undefined);
      void SurakshakNative.stopSpeechRecognition().catch(() => undefined);
      void SurakshakNative.stopFakeCallRingtone?.().catch(() => undefined);
    }

    for (const listener of this.listeners) {
      try {
        listener(true, incidentId);
      } catch {
        // ignore listener errors
      }
    }
  }

  deactivate(): void {
    if (!this.suppressed && this.activeIncidentId === null) return;
    this.suppressed = false;
    this.activeIncidentId = null;
    for (const listener of this.listeners) {
      try {
        listener(false, null);
      } catch {
        // ignore listener errors
      }
    }
  }
}

export const sosAudioSuppressor = new SosAudioSuppressor();
