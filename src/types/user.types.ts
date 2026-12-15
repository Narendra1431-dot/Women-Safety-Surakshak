import type { Timestamp } from '@/types/common.types';

export type Language = 'en' | 'hi' | 'mr' | 'te';

export interface User {
  userId: string;
  name: string;
  phone: string;
  profilePhotoUrl: string;
  city: string;
  state: string;
  language: Language;
  isGuest: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  isPredefined: boolean;
  isPrimary?: boolean;
  isSecondary?: boolean;
  smsEnabled?: boolean;
  callEnabled?: boolean;
  verified?: boolean;
  order: number;
}

export type TrustedCircleAlertLevel = 'all' | 'primary';

export interface TrustedCircle {
  id: string;
  name: string;
  contactIds: string[];
  alertLevel: TrustedCircleAlertLevel;
}

export type CreateUserInput = Pick<
  User,
  'name' | 'phone' | 'city' | 'language' | 'profilePhotoUrl'
>;
