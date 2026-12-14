import { COLORS } from '@/constants/colors';
import type { HelpCategory, PinColor, UnsafeAreaCategory } from '@/types/location.types';

export const PIN_HEX: Record<PinColor, string> = {
  orange: COLORS.SAFFRON,
  red: COLORS.PRIMARY_RED,
};

export const PIN_CIRCLE_STROKE: Record<PinColor, string> = {
  orange: 'rgba(250,140,22,0.5)',
  red: 'rgba(212,56,13,0.5)',
};

export const PIN_CIRCLE_FILL: Record<PinColor, string> = {
  orange: 'rgba(250,140,22,0.1)',
  red: 'rgba(212,56,13,0.1)',
};

export const UNSAFE_CATEGORY_LABEL_KEY: Record<UnsafeAreaCategory, string> = {
  poorly_lit: 'map.poorlyLit',
  isolated: 'map.isolated',
  harassment_reported: 'map.harassmentReported',
  other: 'map.other',
};

export const UNSAFE_AREA_CATEGORIES: readonly UnsafeAreaCategory[] = [
  'poorly_lit',
  'isolated',
  'harassment_reported',
  'other',
];

export const HELP_CATEGORIES: readonly HelpCategory[] = [
  'police',
  'hospital',
  'clinic',
  'government_hospital',
  'private_hospital',
  'fire_station',
  'pharmacy',
  'medical_shop',
  'ambulance',
  'women_help_centre',
  'emergency_support',
  'grocery',
  'shop',
  'bakery',
  'restaurant',
  'petrol_station',
  'public_transport',
];

export const HELP_CATEGORY_LABEL_KEY: Record<HelpCategory, string> = {
  police: 'location.policeStations',
  hospital: 'location.hospitals',
  government_hospital: 'mapCat.govHospital',
  private_hospital: 'mapCat.privateHospital',
  clinic: 'mapCat.clinic',
  fire_station: 'location.fireStations',
  pharmacy: 'location.pharmacies',
  medical_shop: 'mapCat.medicalShop',
  ambulance: 'mapCat.ambulance',
  women_help_centre: 'mapCat.womenHelp',
  emergency_support: 'mapCat.emergencySupport',
  grocery: 'mapCat.grocery',
  shop: 'mapCat.shop',
  bakery: 'mapCat.bakery',
  restaurant: 'mapCat.restaurant',
  petrol_station: 'mapCat.petrolStation',
  public_transport: 'mapCat.publicTransport',
};

export const HELP_CATEGORY_COLORS: Record<HelpCategory, string> = {
  police: COLORS.POLICE_BLUE,
  hospital: COLORS.HOSPITAL_RED,
  clinic: '#F43F5E',
  government_hospital: COLORS.HOSPITAL_RED,
  private_hospital: '#E11D48',
  fire_station: COLORS.SAFFRON,
  pharmacy: COLORS.PHARMACY_GREEN,
  medical_shop: '#10B981',
  ambulance: '#DC2626',
  women_help_centre: COLORS.SHAKTI_PURPLE,
  emergency_support: '#7C3AED',
  grocery: '#059669',
  shop: '#0D9488',
  bakery: '#D97706',
  restaurant: '#EA580C',
  petrol_station: '#4F46E5',
  public_transport: '#0284C7',
};
