export type SOSTriggerMethod = 'button' | 'shake' | 'volume' | 'suspicious_follow';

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
  type: SMSAlertType;
  locationUrl: string;
  messagePreview?: string;
}

export interface EmergencyContactFormValues {
  name: string;
  phone: string;
  relationship: string;
}

export interface EvidenceRecordingRecord {
  id: string;
  createdAt: number;
  durationSeconds: number;
  sizeBytes: number;
  mimeType: string;
  note: string;
  audioUrl?: string;
  locationUrl?: string;
}
