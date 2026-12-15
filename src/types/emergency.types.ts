export type SOSTriggerMethod = 'button' | 'shake' | 'volume' | 'suspicious_follow' | 'long_press';
export type SOSActivationGesture = 'triple_tap' | 'long_press' | 'instant';

export type SMSDeliveryStatus =
  | 'draft_requested'
  | 'handoff_opened'
  | 'queued'
  | 'provider_accepted'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'unknown';

export type SOSEventStatus = 'triggered' | 'cancelled' | 'dispatched' | 'failed';

export interface SOSState {
  isActive: boolean;
  countdown: number;
  triggerMethod: SOSTriggerMethod | null;
  isSirenActive: boolean;
  isRecording: boolean;
}

export interface SMSAlertResult {
  sent: string[];
  failed: string[];
  isDraftFallback?: boolean;
  isAirplaneMode?: boolean;
}

export type SMSAlertType =
  | 'sos'
  | 'low_battery'
  | 'safe_journey'
  | 'live_location'
  | 'checkin_missed';

export interface SMSAlertRecord {
  id: string;
  timestamp: number;
  contactsSent: string[];
  contactsFailed: string[];
  recipientPhones?: string[];
  type: SMSAlertType;
  status?: SMSDeliveryStatus;
  failureReason?: string;
  retryCount?: number;
  locationUrl: string;
  messagePreview?: string;
}

export interface SOSEventRecord {
  id: string;
  timestamp: number;
  triggerMethod: SOSTriggerMethod;
  status: SOSEventStatus;
  locationUrl: string;
  gpsStatus: string;
  primaryContactPhone?: string;
  recipientCount: number;
  smsStatus: SMSDeliveryStatus;
  smsRecordId?: string;
  serverSynced?: boolean;
  error?: string;
}

export interface EmergencyContactFormValues {
  name: string;
  phone: string;
  relationship: string;
}

export type RecordingUploadStatus =
  | 'local_only'
  | 'pending_consent'
  | 'uploading'
  | 'uploaded'
  | 'failed'
  | 'cancelled';

export interface EvidenceRecordingRecord {
  id: string;
  filename?: string;
  createdAt: number;
  durationSeconds: number;
  sizeBytes: number;
  mimeType: string;
  note: string;
  audioUrl?: string;
  localPath?: string;
  storageBackend?: 'android_private' | 'indexeddb' | 'memory';
  uploadStatus?: RecordingUploadStatus;
  protectionStatus?: 'standard' | 'protected_evidence';
  consentStatus?: 'granted' | 'not_granted';
  cloudPath?: string;
  locationUrl?: string;
}

export type CheckInState =
  | 'idle'
  | 'monitoring'
  | 'reminder_pending'
  | 'safe'
  | 'help_requested'
  | 'cancelled'
  | 'escalating'
  | 'escalated'
  | 'failed';

export type EscalationDeliveryStatus =
  | 'requested'
  | 'handoff_opened'
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'unknown';

export interface CheckInSessionConfig {
  intervalMinutes: number;
  stationaryDetectionEnabled: boolean;
  stationaryThresholdMs: number;
  reminderRepeatSeconds: number;
  maxMissedReminders: number;
  autoEscalateConsent: boolean;
  consentAcceptedAt: number | null;
  locationSharingEnabled: boolean;
}

export interface CheckInReminderRecord {
  id: string;
  triggeredAt: number;
  reason: 'interval_elapsed' | 'stationary_5min' | 'repeat_reminder';
  respondedAt?: number;
  response?: 'safe' | 'help' | 'cancel' | 'missed';
}

export interface CheckInEscalationAttempt {
  id: string;
  sessionId: string;
  timestamp: number;
  triggerReason: 'help_requested' | 'missed_checkin_auto_escalation';
  status: EscalationDeliveryStatus;
  recipientPhones: string[];
  locationUrl: string;
  smsComposerUrl?: string;
  error?: string;
  serverSynced?: boolean;
}

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type SafetyStatus = 'safe' | 'in_danger' | 'need_help' | 'unknown';
export type AttachmentType = 'photo' | 'video' | 'audio' | 'document' | 'voice_note';

export interface IncidentAttachment {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  type: AttachmentType;
  dataUrl?: string;
  localPath?: string;
  durationSeconds?: number;
  uploadStatus: 'pending' | 'uploading' | 'uploaded' | 'failed' | 'local_only';
  uploadProgress?: number;
  downloadUrl?: string;
  thumbnailUrl?: string;
  createdAt: number;
}

export interface VoiceTranscription {
  id: string;
  attachmentId: string;
  transcript: string;
  language: 'en' | 'te' | 'hi' | 'mr' | 'auto';
  confidence: number;
  isEdited: boolean;
  createdAt: number;
  updatedAt: number;
}
