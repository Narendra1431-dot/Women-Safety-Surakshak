import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';

class SirenAudioController {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private sweepTimer: number | null = null;
  private ringTimer: number | null = null;

  startSiren(): void {
    this.stopSiren();
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.osc = this.ctx.createOscillator();
      this.gain = this.ctx.createGain();
      this.osc.type = 'sawtooth';
      this.osc.frequency.setValueAtTime(720, this.ctx.currentTime);
      this.gain.gain.setValueAtTime(0.28, this.ctx.currentTime);
      this.osc.connect(this.gain);
      this.gain.connect(this.ctx.destination);
      this.osc.start();

      let high = true;
      this.sweepTimer = window.setInterval(() => {
        if (!this.ctx || !this.osc) return;
        const target = high ? 1180 : 680;
        this.osc.frequency.linearRampToValueAtTime(target, this.ctx.currentTime + 0.35);
        high = !high;
      }, 400);
    } catch {
      // ignore audio autoplay restrictions
    }
  }

  stopSiren(): void {
    if (this.sweepTimer !== null) {
      window.clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    try {
      this.osc?.stop();
      this.osc?.disconnect();
      this.gain?.disconnect();
      void this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.osc = null;
    this.gain = null;
    this.ctx = null;
  }

  private ringtoneGeneration = 0;
  private ringtoneActive = false;

  isRingtoneActive(): boolean {
    return this.ringtoneActive;
  }

  startRingtone(volume = 0.95): void {
    this.stopRingtone();
    if (sosAudioSuppressor.isSuppressed()) return;
    const clampedVol = Math.max(0.05, Math.min(1.0, volume));
    const gen = ++this.ringtoneGeneration;
    this.ringtoneActive = true;

    if (isAndroidNativeApp()) {
      void SurakshakNative.startFakeCallRingtone({ volume: clampedVol })
        .then((res) => {
          if (gen !== this.ringtoneGeneration || sosAudioSuppressor.isSuppressed()) {
            void SurakshakNative.stopFakeCallRingtone().catch(() => undefined);
            return;
          }
          if (!res.started) {
            const systemMuted =
              res.dndActive ||
              res.reason === 'device_silent' ||
              res.reason === 'device_vibrate' ||
              res.reason === 'dnd_active';
            if (systemMuted) {
              this.ringtoneActive = false;
              return;
            }
            // Fallback to WebAudio burst only when native playback errored in normal mode
            this.startWebRingtoneLoop(clampedVol);
          }
        })
        .catch(() => {
          if (gen === this.ringtoneGeneration && !sosAudioSuppressor.isSuppressed()) {
            this.startWebRingtoneLoop(clampedVol);
          }
        });
      return;
    }

    this.startWebRingtoneLoop(clampedVol);
  }

  private startWebRingtoneLoop(clampedVol: number): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const playBurst = (): void => {
      if (sosAudioSuppressor.isSuppressed() || !this.ringtoneActive) {
        this.stopRingtone();
        return;
      }
      try {
        const ctx = new AudioCtx();
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(440, ctx.currentTime);
        osc2.frequency.setValueAtTime(480, ctx.currentTime);
        gain.gain.setValueAtTime(0.55 * clampedVol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.85);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        osc1.start();
        osc2.start();
        osc1.stop(ctx.currentTime + 0.9);
        osc2.stop(ctx.currentTime + 0.9);
        window.setTimeout(() => void ctx.close().catch(() => undefined), 1000);
      } catch {
        // ignore audio restriction
      }
    };

    playBurst();
    this.ringTimer = window.setInterval(playBurst, 2000);
  }

  stopRingtone(): void {
    this.ringtoneGeneration += 1;
    this.ringtoneActive = false;
    if (this.ringTimer !== null) {
      window.clearInterval(this.ringTimer);
      this.ringTimer = null;
    }
    if (isAndroidNativeApp()) {
      void SurakshakNative.stopFakeCallRingtone().catch(() => undefined);
    }
  }
}

export const sirenService = new SirenAudioController();
