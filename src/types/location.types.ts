import type { Timestamp } from '@/types/common.types';

export type UnsafeAreaCategory = 'poorly_lit' | 'isolated' | 'harassment_reported' | 'other';
export type UnsafeAreaStatus = 'pending' | 'approved';
export type PinColor = 'orange' | 'red';
export type SafeJourneyStatus = 'active' | 'arrived' | 'alert_sent' | 'cancelled';

export type GpsStatus =
  | 'acquiring'
  | 'active'
  | 'last_known'
  | 'disabled'
  | 'permission_denied'
  | 'unavailable';

export type LocationSource = 'live_gps' | 'last_known' | null;

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp: number;
}

export type LiveLocationStatus = 'active' | 'arrived' | 'ended' | 'lost_contact';
export type LiveTrackingProfile = 'moving' | 'walking' | 'stationary' | 'low_battery';

export interface LiveLocationTelemetry {
  accuracy?: number;
  speed?: number;
  heading?: number;
  batteryLevel?: number;
  isCharging?: boolean;
  trackingProfile?: LiveTrackingProfile;
}

export interface PlaceLocation {
  name: string;
  latitude: number;
  longitude: number;
}

export interface LiveLocationSession extends LiveLocationTelemetry {
  id: string;
  userId: string;
  deviceId?: string;
  latitude: number;
  longitude: number;
  locationUrl: string;
  sharedWithUserIds: string[];
  startedAt: Timestamp;
  expiresAt: Timestamp;
  isActive: boolean;
  shareToken?: string;
  status?: LiveLocationStatus;
  lastFixAt?: Timestamp;
  destination?: PlaceLocation;
  eta?: { minutes: number; computedAt: Timestamp };
}

export interface LiveLocationPoint {
  latitude: number;
  longitude: number;
  recordedAt: Timestamp;
}

export interface SafeJourneySession {
  id: string;
  userId: string;
  destinationName: string;
  destinationLatitude: number;
  destinationLongitude: number;
  etaMinutes: number;
  sharedWithUserIds: string[];
  startedAt: Timestamp;
  expectedArrivalAt: Timestamp;
  status: SafeJourneyStatus;
}

export type HelpCategory =
  | 'police'
  | 'hospital'
  | 'clinic'
  | 'government_hospital'
  | 'private_hospital'
  | 'fire_station'
  | 'pharmacy'
  | 'medical_shop'
  | 'ambulance'
  | 'women_help_centre'
  | 'emergency_support'
  | 'grocery'
  | 'shop'
  | 'bakery'
  | 'restaurant'
  | 'petrol_station'
  | 'public_transport';

export interface NearbyPlace {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  isOpen: boolean | null;
  openingHoursText?: string;
  distanceKm: number;
  phoneNumber?: string;
  website?: string;
  category?: HelpCategory;
  source?: 'google_places' | 'openstreetmap' | 'nominatim';
  attribution?: string;
  retrievedAt?: number;
}

export interface UnsafeArea {
  id: string;
  reportedBy: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  title: string;
  description: string;
  category: UnsafeAreaCategory;
  status: UnsafeAreaStatus;
  pinColor: PinColor;
  upvotes: number;
  downvotes: number;
  voterIds: string[];
  createdAt: Timestamp;
}

export type IncidentStatus =
  | 'draft'
  | 'queued_offline'
  | 'submitted'
  | 'synced'
  | 'under_review'
  | 'acknowledged'
  | 'closed';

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

export interface IncidentEvidencePhoto {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  dataUrl: string;
}

export interface IncidentReport {
  id: string;
  incidentCode?: string;
  reportedBy: string;
  title: string;
  description: string;
  category: UnsafeAreaCategory;
  latitude: number | null;
  longitude: number | null;
  accuracy?: number | null;
  locationLabel: string;
  address?: string | null;
  isAnonymous: boolean;
  shareWithCommunity?: boolean;
  communityPostId?: string | null;
  status?: IncidentStatus;
  incidentAt?: number;
  createdAt: number;
  updatedAt?: number;
  photos?: IncidentEvidencePhoto[];
  attachments?: IncidentAttachment[];
  voiceTranscriptions?: VoiceTranscription[];
  severity?: IncidentSeverity;
  safetyStatus?: SafetyStatus;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  uploadProgress?: number;
  syncError?: string | null;
  quickReport?: boolean;
}
