import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { transcriptionService, type TranscriptionLanguage } from '@/services/transcription/transcription.service';
import type { IncidentAttachment, VoiceTranscription, AttachmentType } from '@/types/emergency.types';

export interface AttachmentValidationResult {
  valid: boolean;
  error?: string;
}

export interface ProcessedAttachment {
  attachment: IncidentAttachment;
  transcription?: VoiceTranscription | null;
}

const ALLOWED_MIME_TYPES: Record<AttachmentType, string[]> = {
  photo: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'],
  video: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska', 'video/3gpp'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/3gpp'],
  document: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/csv'],
  voice_note: ['audio/mpeg', 'audio/wav', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/3gpp'],
};

const MAX_SIZES: Record<AttachmentType, number> = {
  photo: 5 * 1024 * 1024,
  video: 20 * 1024 * 1024,
  audio: 10 * 1024 * 1024,
  document: 10 * 1024 * 1024,
  voice_note: 5 * 1024 * 1024,
};

function detectAttachmentType(file: File): AttachmentType {
  if (file.type.startsWith('image/')) return 'photo';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'voice_note';
  return 'document';
}

function validateAttachment(file: File, type: AttachmentType): AttachmentValidationResult {
  const allowedTypes = ALLOWED_MIME_TYPES[type] || ALLOWED_MIME_TYPES[detectAttachmentType(file)];
  if (!allowedTypes.includes(file.type)) {
    return { valid: false, error: `File type ${file.type} not allowed for ${type} attachments.` };
  }

  const maxSize = MAX_SIZES[type];
  if (file.size > maxSize) {
    const maxMB = Math.round(maxSize / (1024 * 1024));
    return { valid: false, error: `File size exceeds ${maxMB} MB limit for ${type} attachments.` };
  }

  return { valid: true };
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

class AttachmentService {
  private pendingUploads = new Map<string, { abort: () => void; progress: (p: number) => void }>();

  validateFile(file: File, explicitType?: AttachmentType): AttachmentValidationResult {
    const type = explicitType || detectAttachmentType(file);
    return validateAttachment(file, type);
  }

  async processFiles(files: File[], options?: {
    explicitType?: AttachmentType;
    transcribeVoiceNotes?: boolean;
    transcriptionLanguage?: TranscriptionLanguage;
    onProgress?: (fileId: string, progress: number) => void;
  }): Promise<ProcessedAttachment[]> {
    const results: ProcessedAttachment[] = [];

    for (const file of files) {
      const type = options?.explicitType || detectAttachmentType(file);
      const validation = this.validateFile(file, type);
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      const attachmentId = generateId('att');
      const dataUrl = await readFileAsDataUrl(file);

      const attachment: IncidentAttachment = {
        id: attachmentId,
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type,
        type,
        dataUrl,
        uploadStatus: 'local_only',
        uploadProgress: 0,
        createdAt: Date.now(),
      };

      let transcription: VoiceTranscription | null = null;

      if ((type === 'voice_note' || type === 'audio') && options?.transcribeVoiceNotes) {
        try {
          const transcriptResult = await this.transcribeAttachment(attachment, options.transcriptionLanguage || 'auto');
          if (transcriptResult) {
            transcription = {
              id: generateId('trn'),
              attachmentId,
              transcript: transcriptResult.transcript,
              language: transcriptResult.language,
              confidence: transcriptResult.confidence,
              isEdited: false,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
          }
        } catch (err) {
          console.warn('Transcription failed for attachment:', attachmentId, err);
        }
      }

      results.push({ attachment, transcription });
    }

    return results;
  }

  private async transcribeAttachment(attachment: IncidentAttachment, language: TranscriptionLanguage): Promise<{ transcript: string; language: TranscriptionLanguage; confidence: number } | null> {
    if (!attachment.dataUrl || !attachment.dataUrl.startsWith('data:audio/')) {
      return null;
    }

    try {
      const result = await transcriptionService.transcribeAudioFile(attachment.dataUrl, language);
      if (result) {
        return {
          transcript: result.transcript,
          language: result.language,
          confidence: result.confidence,
        };
      }
    } catch (err) {
      console.warn('Transcription error:', err);
    }

    return null;
  }

  async recordVoiceNote(options?: {
    maxDurationSeconds?: number;
    transcriptionLanguage?: TranscriptionLanguage;
    onProgress?: (durationSeconds: number) => void;
    onTranscriptionUpdate?: (transcript: string, isFinal: boolean) => void;
  }): Promise<ProcessedAttachment | null> {
    const isAndroid = isAndroidNativeApp();

    if (isAndroid) {
      return this.recordVoiceNoteNative(options);
    }

    return this.recordVoiceNoteWeb(options);
  }

  private async recordVoiceNoteNative(options?: {
    maxDurationSeconds?: number;
    transcriptionLanguage?: TranscriptionLanguage;
    onProgress?: (durationSeconds: number) => void;
    onTranscriptionUpdate?: (transcript: string, isFinal: boolean) => void;
  }): Promise<ProcessedAttachment | null> {
    try {
      const hasPerm = await SurakshakNative.requestMicrophonePermission();
      if (!hasPerm) {
        throw new Error('Microphone permission denied');
      }

      const maxDuration = options?.maxDurationSeconds || 120;
      const res = await SurakshakNative.startVoiceNoteRecording({
        maxDurationSeconds: maxDuration,
        enableTranscription: true,
        transcriptionLanguage: LANGUAGE_MAP[options?.transcriptionLanguage || 'auto'],
      });

      if (!res.started || !res.recordingId) {
        throw new Error(res.error ?? 'Failed to start voice note recording');
      }

      const recordingId = res.recordingId;
      let transcription: VoiceTranscription | null = null;

      if (options?.onTranscriptionUpdate) {
        await SurakshakNative.addListener('onVoiceNoteTranscription', (event: { recordingId: string; transcript: string; isFinal: boolean; confidence: number }) => {
          if (event.recordingId === recordingId) {
            options.onTranscriptionUpdate?.(event.transcript, event.isFinal);
            if (event.isFinal) {
              transcription = {
                id: generateId('trn'),
                attachmentId: recordingId,
                transcript: event.transcript,
                language: options?.transcriptionLanguage || 'auto',
                confidence: event.confidence,
                isEdited: false,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
            }
          }
        });
      }

      if (options?.onProgress) {
        await SurakshakNative.addListener('onVoiceNoteProgress', (event: { recordingId: string; durationSeconds: number }) => {
          if (event.recordingId === recordingId) {
            options.onProgress?.(event.durationSeconds);
          }
        });
      }

      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          reject(new Error('Recording timeout'));
        }, (maxDuration + 5) * 1000);

        SurakshakNative.addListener('onVoiceNoteComplete', (event: { recordingId: string; localPath: string; durationSeconds: number; sizeBytes: number; mimeType: string }) => {
          if (event.recordingId === recordingId) {
            window.clearTimeout(timeout);
            resolve();
          }
        });

        SurakshakNative.addListener('onVoiceNoteError', (event: { recordingId: string; error: string }) => {
          if (event.recordingId === recordingId) {
            window.clearTimeout(timeout);
            reject(new Error(event.error));
          }
        });
      });

      const completeEvent = await new Promise<{ localPath: string; durationSeconds: number; sizeBytes: number; mimeType: string }>((resolve) => {
        SurakshakNative.addListener('onVoiceNoteComplete', (event: { recordingId: string; localPath: string; durationSeconds: number; sizeBytes: number; mimeType: string }) => {
          if (event.recordingId === recordingId) {
            resolve(event);
          }
        });
      });

      const attachment: IncidentAttachment = {
        id: recordingId,
        name: `voice_note_${new Date().toISOString().slice(0, 19).replace(/[:.]/g, '-')}.m4a`,
        sizeBytes: completeEvent.sizeBytes,
        mimeType: completeEvent.mimeType,
        type: 'voice_note',
        localPath: completeEvent.localPath,
        durationSeconds: completeEvent.durationSeconds,
        uploadStatus: 'local_only',
        createdAt: Date.now(),
      };

      return { attachment, transcription };
    } catch (err) {
      console.error('Native voice note recording failed:', err);
      throw err;
    }
  }

  private async recordVoiceNoteWeb(options?: {
    maxDurationSeconds?: number;
    transcriptionLanguage?: TranscriptionLanguage;
    onProgress?: (durationSeconds: number) => void;
    onTranscriptionUpdate?: (transcript: string, isFinal: boolean) => void;
  }): Promise<ProcessedAttachment | null> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Audio recording not supported on this platform');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });

      const chunks: Blob[] = [];
      let transcription: VoiceTranscription | null = null;
      let startTime = Date.now();
      let progressInterval: number | null = null;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const recordingPromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => {
          stream.getTracks().forEach(t => t.stop());
          if (progressInterval) window.clearInterval(progressInterval);
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          resolve(blob);
        };
        recorder.onerror = (ev) => reject(new Error('Recording failed'));
      });

      recorder.start(100);

      if (options?.onProgress) {
        progressInterval = window.setInterval(() => {
          options.onProgress?.(Math.floor((Date.now() - startTime) / 1000));
        }, 1000);
      }

      if (options?.transcriptionLanguage && options.onTranscriptionUpdate) {
        const transcribeLang = options.transcriptionLanguage;
        await transcriptionService.startListening({
          onPartialResult: (result) => {
            options.onTranscriptionUpdate?.(result.transcript, false);
          },
          onFinalResult: (result) => {
            options.onTranscriptionUpdate?.(result.transcript, true);
            transcription = {
              id: generateId('trn'),
              attachmentId: '',
              transcript: result.transcript,
              language: result.language,
              confidence: result.confidence,
              isEdited: false,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            };
          },
          onError: (err) => console.warn('Transcription error during recording:', err),
        });
      }

      const maxDuration = options?.maxDurationSeconds || 120;
      const stopPromise = new Promise<void>((resolve) => {
        window.setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
          resolve();
        }, maxDuration * 1000);
      });

      await Promise.race([recordingPromise, stopPromise]);

      if (options?.transcriptionLanguage && transcriptionService.isActive()) {
        await transcriptionService.stopListening();
      }

      const blob = await recordingPromise;
      const attachmentId = generateId('att');

      const attachment: IncidentAttachment = {
        id: attachmentId,
        name: `voice_note_${new Date().toISOString().slice(0, 19).replace(/[:.]/g, '-')}.webm`,
        sizeBytes: blob.size,
        mimeType: blob.type || 'audio/webm',
        type: 'voice_note',
        dataUrl: await readFileAsDataUrl(blob),
        durationSeconds: Math.floor((Date.now() - startTime) / 1000),
        uploadStatus: 'local_only',
        createdAt: Date.now(),
      };

      if (transcription) {
        (transcription as VoiceTranscription).attachmentId = attachmentId;
      }

      return { attachment, transcription };
    } catch (err) {
      console.error('Web voice note recording failed:', err);
      throw err;
    }
  }

  createThumbnail(file: File): Promise<string | null> {
    return new Promise((resolve) => {
      if (!file.type.startsWith('video/') && !file.type.startsWith('image/')) {
        resolve(null);
        return;
      }

      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;

      video.onloadedmetadata = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 90;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          video.currentTime = 1;
          video.onseeked = () => {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.7));
          };
        } else {
          resolve(null);
        }
      };

      video.onerror = () => resolve(null);
      video.src = URL.createObjectURL(file);
    });
  }

  revokeDataUrl(dataUrl: string): void {
    if (dataUrl.startsWith('blob:')) {
      URL.revokeObjectURL(dataUrl);
    }
  }
}

export const attachmentService = new AttachmentService();

const LANGUAGE_MAP: Record<TranscriptionLanguage, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  auto: 'en-IN',
};