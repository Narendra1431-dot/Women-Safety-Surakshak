import { SMS_SEGMENT_LIMITS } from '@/constants/config';
import { isAndroidNativeApp, type NativeBatteryHealth, SurakshakNative } from '@/services/android/surakshak-native';
import type { Language } from '@/types/user.types';

interface SOSTemplateInput {
  name: string;
  locationUrl: string;
  time: string;
}

interface LowBatteryTemplateInput {
  name: string;
  locationUrl: string;
}

interface SafeJourneyTemplateInput {
  name: string;
  destination: string;
  etaTime: string;
  locationUrl: string;
}

interface SafeJourneyEtaExtendedTemplateInput {
  name: string;
  destination: string;
  newEtaTime: string;
}

interface SafeJourneyCancelledTemplateInput {
  name: string;
  destination: string;
}

interface SafeJourneyArrivedTemplateInput {
  name: string;
  destination: string;
}

interface LiveLocationTemplateInput {
  name: string;
  locationUrl: string;
  untilTime: string;
}

interface CheckInMissedTemplateInput {
  name: string;
  locationUrl: string;
}

const SOS_TEMPLATES: Record<Language, (input: SOSTemplateInput) => string> = {
  en: ({ name, locationUrl, time }) =>
    `EMERGENCY SOS from ${name}!\nLocation: ${locationUrl}\nTime: ${time}\nPlease help or call 112.\n— Women Safety`,
  hi: ({ name, locationUrl, time }) =>
    `${name} की ओर से आपातकालीन SOS!\nस्थान: ${locationUrl}\nसमय: ${time}\nकृपया मदद करें या 112 पर कॉल करें।\n— Women Safety`,
  mr: ({ name, locationUrl, time }) =>
    `${name} कडून आणीबाणी SOS!\nस्थान: ${locationUrl}\nवेळ: ${time}\nकृपया मदत करा किंवा 112 वर कॉल करा.\n— Women Safety`,
  te: ({ name, locationUrl, time }) =>
    `${name} నుండి అత్యవసర SOS!\nస్థానం: ${locationUrl}\nసమయం: ${time}\nదయచేసి సహాయం చేయండి లేదా 112కు కాల్ చేయండి.\n— Women Safety`,
};

const LOW_BATTERY_TEMPLATES: Record<Language, (input: LowBatteryTemplateInput) => string> = {
  en: ({ name, locationUrl }) =>
    `${name}'s phone battery is critically low (<20%).\nLast known location: ${locationUrl}\n— Women Safety`,
  hi: ({ name, locationUrl }) =>
    `${name} के फ़ोन की बैटरी बहुत कम है (<20%)।\nअंतिम ज्ञात स्थान: ${locationUrl}\n— Women Safety`,
  mr: ({ name, locationUrl }) =>
    `${name} यांच्या फोनची बॅटरी अत्यंत कमी आहे (<20%).\nशेवटचे स्थान: ${locationUrl}\n— Women Safety`,
  te: ({ name, locationUrl }) =>
    `${name} ఫోన్ బ్యాటరీ చాలా తక్కువగా ఉంది (<20%).\nచివరి స్థానం: ${locationUrl}\n— Women Safety`,
};

const SAFE_JOURNEY_TEMPLATES: Record<Language, (input: SafeJourneyTemplateInput) => string> = {
  en: ({ name, destination, etaTime, locationUrl }) =>
    `${name} has not checked in as safe for their journey to ${destination} (ETA ${etaTime}).\n` +
    `Last known location: ${locationUrl}\n` +
    `Please check on her immediately.\n` +
    `— Women Safety`,
  hi: ({ name, destination, etaTime, locationUrl }) =>
    `${name} अपनी ${destination} की यात्रा (अनुमानित समय ${etaTime}) के लिए सुरक्षित नहीं पहुँची हैं।\n` +
    `अंतिम स्थान: ${locationUrl}\n` +
    `कृपया उनसे तुरंत संपर्क करें।\n` +
    `— Women Safety`,
  mr: ({ name, destination, etaTime, locationUrl }) =>
    `${name} आपल्या ${destination} च्या प्रवासासाठी (अपेक्षित वेळ ${etaTime}) सुरक्षित पोहोचल्या नाहीत.\n` +
    `शेवटचे स्थान: ${locationUrl}\n` +
    `कृपया त्यांच्याशी तातडीने संपर्क साधा.\n` +
    `— Women Safety`,
  te: ({ name, destination, etaTime, locationUrl }) =>
    `${name} ${destination} ప్రయాణానికి (అంచనా సమయం ${etaTime}) సురక్షితంగా చేరుకోలేదు.\n` +
    `చివరి స్థానం: ${locationUrl}\n` +
    `దయచేసి వెంటనే సంప్రదించండి.\n` +
    `— Women Safety`,
};

const SAFE_JOURNEY_START_TEMPLATES: Record<Language, (input: SafeJourneyTemplateInput) => string> =
  {
    en: ({ name, destination, etaTime, locationUrl }) =>
      `${name} started a Safe Journey to ${destination}.\n` +
      `Expected arrival: ${etaTime}.\n` +
      `Current location: ${locationUrl}\n` +
      `— Women Safety`,
    hi: ({ name, destination, etaTime, locationUrl }) =>
      `${name} ने ${destination} के लिए सेफ जर्नी शुरू की है।\n` +
      `अनुमानित पहुँच समय: ${etaTime}।\n` +
      `वर्तमान स्थान: ${locationUrl}\n` +
      `— Women Safety`,
    mr: ({ name, destination, etaTime, locationUrl }) =>
      `${name} ने ${destination} साठी सेफ जर्नी सुरू केली आहे.\n` +
      `अपेक्षित पोहोचण्याची वेळ: ${etaTime}.\n` +
      `सध्याचे स्थान: ${locationUrl}\n` +
      `— Women Safety`,
    te: ({ name, destination, etaTime, locationUrl }) =>
      `${name} ${destination} కు సేఫ్ జర్నీ ప్రారంభించారు.\n` +
      `అంచనా చేరే సమయం: ${etaTime}.\n` +
      `ప్రస్తుత స్థానం: ${locationUrl}\n` +
      `— Women Safety`,
  };

const SAFE_JOURNEY_ETA_EXTENDED_TEMPLATES: Record<
  Language,
  (input: SafeJourneyEtaExtendedTemplateInput) => string
> = {
  en: ({ name, destination, newEtaTime }) =>
    `${name} extended her ETA for the Safe Journey to ${destination}.\n` +
    `New expected arrival: ${newEtaTime}.\n` +
    `— Women Safety`,
  hi: ({ name, destination, newEtaTime }) =>
    `${name} ने ${destination} की सेफ जर्नी का अनुमानित समय बढ़ा दिया है।\n` +
    `नया अनुमानित समय: ${newEtaTime}।\n` +
    `— Women Safety`,
  mr: ({ name, destination, newEtaTime }) =>
    `${name} ने ${destination} च्या प्रवासासाठी पोहोचण्याची वेळ वाढवली आहे.\n` +
    `नवीन पोहोचण्याची वेळ: ${newEtaTime}.\n` +
    `— Women Safety`,
  te: ({ name, destination, newEtaTime }) =>
    `${name} ${destination} సేఫ్ జర్నీ అంచనా సమయాన్ని పొడిగించారు.\n` +
    `కొత్త చేరే సమయం: ${newEtaTime}.\n` +
    `— Women Safety`,
};

const SAFE_JOURNEY_ARRIVED_TEMPLATES: Record<
  Language,
  (input: SafeJourneyArrivedTemplateInput) => string
> = {
  en: ({ name, destination }) =>
    `Women Safety: ${name} has arrived safely at ${destination}. Safe Journey tracking completed.`,
  hi: ({ name, destination }) =>
    `Women Safety: ${name} ${destination} पर सुरक्षित पहुँच चुकी हैं। सेफ जर्नी ट्रैकिंग पूरी हुई।`,
  mr: ({ name, destination }) =>
    `Women Safety: ${name} ${destination} येथे सुरक्षित पोहोचल्या आहेत. सेफ जर्नी ट्रॅकिंग पूर्ण झाले.`,
  te: ({ name, destination }) =>
    `Women Safety: ${name} ${destination} కు సురక్షితంగా చేరుకున్నారు. సేఫ్ జर्నీ ట్రాకింగ్ పూర్తయింది.`,
};

const SAFE_JOURNEY_CANCELLED_TEMPLATES: Record<
  Language,
  (input: SafeJourneyCancelledTemplateInput) => string
> = {
  en: ({ name, destination }) => `Women Safety: ${name} has ended the Safe Journey to ${destination}.`,
  hi: ({ name, destination }) => `Women Safety: ${name} ने ${destination} की सेफ जर्नी समाप्त कर दी है।`,
  mr: ({ name, destination }) =>
    `Women Safety: ${name} ने ${destination} चा सेफ जर्नी प्रवास समाप्त केला आहे.`,
  te: ({ name, destination }) =>
    `Women Safety: ${name} ${destination} సేఫ్ జర్నీని ముగించారు.`,
};

const LIVE_LOCATION_TEMPLATES: Record<Language, (input: LiveLocationTemplateInput) => string> = {
  en: ({ name, locationUrl, untilTime }) =>
    `${name} is sharing her location with you until ${untilTime}.\n` +
    `Location: ${locationUrl}\n` +
    `— Women Safety`,
  hi: ({ name, locationUrl, untilTime }) =>
    `${name} ${untilTime} तक आपके साथ अपना स्थान साझा कर रही हैं।\n` +
    `स्थान: ${locationUrl}\n` +
    `— Women Safety`,
  mr: ({ name, locationUrl, untilTime }) =>
    `${name} ${untilTime} पर्यंत तुमच्यासोबत त्यांचे स्थान शेअर करत आहेत.\n` +
    `स्थान: ${locationUrl}\n` +
    `— Women Safety`,
  te: ({ name, locationUrl, untilTime }) =>
    `${name} ${untilTime} వరకు మీతో తమ స్థానాన్ని పంచుకుంటున్నారు.\n` +
    `స్థానం: ${locationUrl}\n` +
    `— Women Safety`,
};

const CHECKIN_MISSED_TEMPLATES: Record<Language, (input: CheckInMissedTemplateInput) => string> = {
  en: ({ name, locationUrl }) =>
    `${name} has missed her Safe Check-In and could not be reached.\n` +
    `Last known location: ${locationUrl}\n` +
    `Please check on her immediately.\n` +
    `— Women Safety`,
  hi: ({ name, locationUrl }) =>
    `${name} ने अपना सुरक्षित चेक-इन नहीं किया और उनसे संपर्क नहीं हो पाया।\n` +
    `अंतिम स्थान: ${locationUrl}\n` +
    `कृपया उनसे तुरंत संपर्क करें।\n` +
    `— Women Safety`,
  mr: ({ name, locationUrl }) =>
    `${name} ने सुरक्षित चेक-इन केले नाही आणि त्यांच्याशी संपर्क होऊ शकला नाही।\n` +
    `शेवटचे स्थान: ${locationUrl}\n` +
    `कृपया त्यांच्याशी तातडीने संपर्क साधा।\n` +
    `— Women Safety`,
  te: ({ name, locationUrl }) =>
    `${name} సేఫ్ చెక్-ఇన్ చేయలేదు మరియు సంప్రదించలేకపోయాము.\n` +
    `చివరి స్థానం: ${locationUrl}\n` +
    `దయచేసి వెంటనే సంప్రదించండి.\n` +
    `— Women Safety`,
};

export interface SMSCharacterCount {
  isUnicode: boolean;
  charCount: number;
  segmentLimit: number;
  segments: number;
  remainingInSegment: number;
}

const GSM_7_REGEX =
  /^[@£$¥èéùìòÇ\r\nØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;

export function isGsm7String(text: string): boolean {
  return GSM_7_REGEX.test(text);
}

export function calculateSMSCharacterCount(text: string): SMSCharacterCount {
  const isUnicode = !isGsm7String(text);
  const charCount = Array.from(text).length;
  const { single: singleLimit, multi: multiLimit } = isUnicode
    ? SMS_SEGMENT_LIMITS.UCS2
    : SMS_SEGMENT_LIMITS.GSM7;

  const segments =
    charCount <= singleLimit
      ? charCount === 0
        ? 1
        : Math.ceil(charCount / singleLimit)
      : Math.ceil(charCount / multiLimit);

  const segmentLimit = charCount <= singleLimit ? singleLimit : segments * multiLimit;
  const remainingInSegment =
    charCount <= singleLimit ? singleLimit - charCount : segments * multiLimit - charCount;

  return {
    isUnicode,
    charCount,
    segmentLimit,
    segments: Math.max(1, segments),
    remainingInSegment,
  };
}

export function interpolateSOSTemplate(
  template: string,
  variables: { name: string; locationUrl: string; battery?: string | number | null | undefined },
): string {
  let batteryStr = 'N/A';
  if (variables.battery !== undefined && variables.battery !== null) {
    if (typeof variables.battery === 'number') {
      if (variables.battery >= 0) {
        const pct =
          variables.battery <= 1
            ? Math.round(variables.battery * 100)
            : Math.round(variables.battery);
        batteryStr = `${pct}%`;
      }
    } else {
      batteryStr = String(variables.battery);
    }
  }

  return template
    .replace(/\{name\}/gi, () => variables.name)
    .replace(/\{location\}/gi, () => variables.locationUrl)
    .replace(/\{battery\}/gi, () => batteryStr);
}

export type SOSLocationStatus = 'fresh' | 'last_known' | 'unavailable';

export interface EnhancedSOSMessageInput {
  name: string;
  language: Language;
  incidentId: string;
  locationUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  locationTimestamp?: number | null;
  locationStatus: SOSLocationStatus;
  batteryPercent?: number | null;
  isCharging?: boolean | null;
  batteryHealth?: NativeBatteryHealth | null;
  deviceManufacturer?: string | null;
  deviceModel?: string | null;
  installationId?: string | null;
  customTemplate?: string | null;
}

interface EnhancedSOSLabels {
  header: string;
  helpPrompt: (name: string) => string;
  location: string;
  coordinates: string;
  locationStatus: string;
  statusFresh: string;
  statusLastKnown: string;
  statusUnavailable: string;
  time: string;
  accuracy: string;
  battery: string;
  charging: string;
  yes: string;
  no: string;
  batteryHealth: string;
  healthGood: string;
  healthOverheat: string;
  healthDead: string;
  healthOverVoltage: string;
  healthCold: string;
  healthFailure: string;
  unavailable: string;
  device: string;
  surakshakId: string;
  incidentId: string;
  footer: string;
}

const ENHANCED_SOS_LABELS: Record<Language, EnhancedSOSLabels> = {
  en: {
    header: 'SURAKSHAK EMERGENCY SOS',
    helpPrompt: (name) => `${name} needs immediate help!`,
    location: 'Location',
    coordinates: 'Coordinates',
    locationStatus: 'Location Status',
    statusFresh: 'Fresh GPS',
    statusLastKnown: 'Last Known',
    statusUnavailable: 'Unavailable',
    time: 'Time',
    accuracy: 'GPS Accuracy',
    battery: 'Battery',
    charging: 'Charging',
    yes: 'Yes',
    no: 'No',
    batteryHealth: 'Battery Health',
    healthGood: 'Good',
    healthOverheat: 'Overheat',
    healthDead: 'Dead',
    healthOverVoltage: 'Over Voltage',
    healthCold: 'Cold',
    healthFailure: 'Failure',
    unavailable: 'Unavailable',
    device: 'Device',
    surakshakId: 'Surakshak ID',
    incidentId: 'Incident ID',
    footer: 'Please contact me immediately and arrange help.',
  },
  te: {
    header: 'SURAKSHAK అత్యవసర SOS',
    helpPrompt: (name) => `${name} కు తక్షణ సహాయం అవసరం!`,
    location: 'స్థానం',
    coordinates: 'అక్షాంశ రేఖాంశాలు',
    locationStatus: 'స్థాన స్థితి',
    statusFresh: 'తాజా GPS',
    statusLastKnown: 'చివరిగా తెలిసినది',
    statusUnavailable: 'అందుబాటులో లేదు',
    time: 'సమయం',
    accuracy: 'GPS ఖచ్చితత్వం',
    battery: 'బ్యాటరీ',
    charging: 'ఛార్జింగ్',
    yes: 'అవును',
    no: 'కాదు',
    batteryHealth: 'బ్యాటరీ ఆరోగ్యం',
    healthGood: 'మంచిది',
    healthOverheat: 'అధిక వేడి',
    healthDead: 'పాడైంది',
    healthOverVoltage: 'అధిక వోల్టేజ్',
    healthCold: 'చల్లగా ఉంది',
    healthFailure: 'లోపం',
    unavailable: 'అందుబాటులో లేదు',
    device: 'పరికరం',
    surakshakId: 'Surakshak ID',
    incidentId: 'సంఘటన ID',
    footer: 'దయచేసి వెంటనే సంప్రదించి సహాయం ఏర్పాటు చేయండి.',
  },
  hi: {
    header: 'SURAKSHAK आपातकालीन SOS',
    helpPrompt: (name) => `${name} को तुरंत मदद चाहिए!`,
    location: 'स्थान',
    coordinates: 'निर्देशांक',
    locationStatus: 'स्थान स्थिति',
    statusFresh: 'ताज़ा GPS',
    statusLastKnown: 'अंतिम ज्ञात',
    statusUnavailable: 'उपलब्ध नहीं',
    time: 'समय',
    accuracy: 'GPS सटीकता',
    battery: 'बैटरी',
    charging: 'चार्जिंग',
    yes: 'हाँ',
    no: 'नहीं',
    batteryHealth: 'बैटरी स्वास्थ्य',
    healthGood: 'अच्छा',
    healthOverheat: 'अधिक गर्म',
    healthDead: 'खराब',
    healthOverVoltage: 'अधिक वोल्टेज',
    healthCold: 'ठंडा',
    healthFailure: 'विफलता',
    unavailable: 'उपलब्ध नहीं',
    device: 'डिवाइस',
    surakshakId: 'Surakshak ID',
    incidentId: 'घटना ID',
    footer: 'कृपया तुरंत संपर्क करें और मदद की व्यवस्था करें।',
  },
  mr: {
    header: 'SURAKSHAK आणीबाणी SOS',
    helpPrompt: (name) => `${name} ला तात्काळ मदत हवी आहे!`,
    location: 'स्थान',
    coordinates: 'निर्देशांक',
    locationStatus: 'स्थान स्थिती',
    statusFresh: 'ताजे GPS',
    statusLastKnown: 'शेवटचे ज्ञात',
    statusUnavailable: 'उपलब्ध नाही',
    time: 'वेळ',
    accuracy: 'GPS अचूकता',
    battery: 'बॅटरी',
    charging: 'चार्जिंग',
    yes: 'होय',
    no: 'नाही',
    batteryHealth: 'बॅटरी आरोग्य',
    healthGood: 'चांगले',
    healthOverheat: 'अती गरम',
    healthDead: 'निकामी',
    healthOverVoltage: 'अतिरिक्त व्होल्टेज',
    healthCold: 'थंड',
    healthFailure: 'दोष',
    unavailable: 'उपलब्ध नाही',
    device: 'डिव्हाइस',
    surakshakId: 'Surakshak ID',
    incidentId: 'घटना ID',
    footer: 'कृपया तात्काळ संपर्क साधा आणि मदतीची व्यवस्था करा.',
  },
};

function formatBatteryHealthLabel(
  health: NativeBatteryHealth | null | undefined,
  labels: EnhancedSOSLabels,
): string {
  switch (health) {
    case 'GOOD':
      return labels.healthGood;
    case 'OVERHEAT':
      return labels.healthOverheat;
    case 'DEAD':
      return labels.healthDead;
    case 'OVER_VOLTAGE':
      return labels.healthOverVoltage;
    case 'COLD':
      return labels.healthCold;
    case 'UNSPECIFIED_FAILURE':
      return labels.healthFailure;
    default:
      return labels.unavailable;
  }
}

export function buildEnhancedSOSMessage(input: EnhancedSOSMessageInput): string {
  const lang: Language = ENHANCED_SOS_LABELS[input.language] ? input.language : 'en';
  const labels = ENHANCED_SOS_LABELS[lang];
  const hasCoords =
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude);

  const locationValue =
    hasCoords && input.locationUrl
      ? input.locationUrl
      : labels.statusUnavailable;

  const statusLabel =
    input.locationStatus === 'fresh'
      ? labels.statusFresh
      : input.locationStatus === 'last_known'
        ? labels.statusLastKnown
        : labels.statusUnavailable;

  const formattedTime = new Date(
    typeof input.locationTimestamp === 'number' && Number.isFinite(input.locationTimestamp)
      ? input.locationTimestamp
      : Date.now(),
  ).toLocaleString('en-IN');

  const lines: string[] = [];

  if (typeof input.customTemplate === 'string' && input.customTemplate.trim().length > 0) {
    const trimmed = input.customTemplate.trim();
    const interpolated = interpolateSOSTemplate(trimmed, {
      name: input.name,
      locationUrl: locationValue,
      battery: input.batteryPercent,
    }).replace(/\{time\}/gi, () => formattedTime);
    lines.push(interpolated);
    if (!/\{location\}/i.test(trimmed)) {
      lines.push(`${labels.location}: ${locationValue}`);
    }
  } else {
    lines.push(labels.header);
    lines.push(labels.helpPrompt(input.name));
    lines.push(`${labels.location}: ${locationValue}`);
  }

  lines.push(
    `${labels.coordinates}: ${
      hasCoords
        ? `Latitude: ${input.latitude!.toFixed(6)}, Longitude: ${input.longitude!.toFixed(6)}`
        : labels.statusUnavailable
    }`,
  );
  lines.push(`${labels.locationStatus}: ${statusLabel}`);
  lines.push(`${labels.time}: ${formattedTime}`);

  if (typeof input.accuracyMeters === 'number' && Number.isFinite(input.accuracyMeters)) {
    lines.push(`${labels.accuracy}: ±${Math.round(input.accuracyMeters)}m`);
  }

  const hasBattery =
    typeof input.batteryPercent === 'number' && Number.isFinite(input.batteryPercent);
  lines.push(
    `${labels.battery}: ${hasBattery ? `${Math.round(input.batteryPercent!)}%` : labels.unavailable}`,
  );

  if (typeof input.isCharging === 'boolean') {
    lines.push(`${labels.charging}: ${input.isCharging ? labels.yes : labels.no}`);
  }

  lines.push(`${labels.batteryHealth}: ${formatBatteryHealthLabel(input.batteryHealth, labels)}`);

  const deviceParts = [input.deviceManufacturer, input.deviceModel]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter((p) => p.length > 0);
  if (deviceParts.length > 0) {
    lines.push(`${labels.device}: ${deviceParts.join(' ')}`);
  }

  if (input.installationId && input.installationId.trim().length > 0) {
    lines.push(`${labels.surakshakId}: ${input.installationId.trim()}`);
  }

  lines.push(`${labels.incidentId}: ${input.incidentId}`);
  if (!input.customTemplate?.trim()) {
    lines.push(labels.footer);
  }

  return lines.join('\n');
}

export function buildSOSMessage(
  name: string,
  locationUrl: string,
  language: Language,
  customTemplate?: string | null,
  batteryLevel?: number | null,
): string {
  const time = new Date().toLocaleString('en-IN');
  if (typeof customTemplate === 'string' && customTemplate.trim().length > 0) {
    const trimmed = customTemplate.trim();
    let message = interpolateSOSTemplate(trimmed, {
      name,
      locationUrl,
      battery: batteryLevel,
    }).replace(/\{time\}/gi, () => time);
    if (!/\{location\}/i.test(trimmed)) {
      message = `${message}\n${locationUrl}`;
    }
    return message;
  }

  return SOS_TEMPLATES[language]({
    name,
    locationUrl,
    time,
  });
}

/**
 * Builds a platform-compatible `sms:` URI to open the user's native SMS composer
 * with pre-filled recipients and body. In web browsers this only opens a draft;
 * it does NOT send or guarantee delivery.
 */
export function buildSmsComposerUrl(recipients: string[], body: string): string {
  const cleaned = recipients
    .map((r) => r.replace(/[^\d+]/g, ''))
    .filter((r) => r.length > 0);
  const recipientPart = cleaned.join(',');
  const separator =
    typeof navigator !== 'undefined' && /iPad|iPhone|iPod/i.test(navigator.userAgent) ? '&' : '?';
  return `sms:${recipientPart}${separator}body=${encodeURIComponent(body)}`;
}

export function openSmsComposer(recipients: string[], body: string): {
  opened: boolean;
  url: string;
} {
  const url = buildSmsComposerUrl(recipients, body);
  if (recipients.length === 0) {
    return { opened: false, url };
  }
  if (isAndroidNativeApp()) {
    void SurakshakNative.openSmsComposer({ recipients, body }).catch(() => undefined);
    return { opened: true, url };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { opened: false, url };
  }
  try {
    const link = document.createElement('a');
    link.href = url;
    link.click();
    return { opened: true, url };
  } catch {
    return { opened: false, url };
  }
}

export function buildLowBatteryMessage(
  name: string,
  locationUrl: string,
  language: Language,
): string {
  return LOW_BATTERY_TEMPLATES[language]({ name, locationUrl });
}

export function buildSafeJourneyMessage(
  name: string,
  destination: string,
  etaTime: string,
  locationUrl: string,
  language: Language,
): string {
  return SAFE_JOURNEY_TEMPLATES[language]({ name, destination, etaTime, locationUrl });
}

export function buildSafeJourneyStartMessage(
  name: string,
  destination: string,
  etaTime: string,
  locationUrl: string,
  language: Language,
): string {
  return SAFE_JOURNEY_START_TEMPLATES[language]({ name, destination, etaTime, locationUrl });
}

export function buildSafeJourneyEtaExtendedMessage(
  name: string,
  destination: string,
  newEtaTime: string,
  language: Language,
): string {
  return SAFE_JOURNEY_ETA_EXTENDED_TEMPLATES[language]({ name, destination, newEtaTime });
}

export function buildSafeJourneyArrivedMessage(
  name: string,
  destination: string,
  language: Language,
): string {
  return SAFE_JOURNEY_ARRIVED_TEMPLATES[language]({ name, destination });
}

export function buildSafeJourneyCancelledMessage(
  name: string,
  destination: string,
  language: Language,
): string {
  return SAFE_JOURNEY_CANCELLED_TEMPLATES[language]({ name, destination });
}

export function buildLiveLocationMessage(
  name: string,
  locationUrl: string,
  untilTime: string,
  language: Language,
): string {
  return LIVE_LOCATION_TEMPLATES[language]({ name, locationUrl, untilTime });
}

export function buildCheckInMissedMessage(
  name: string,
  locationUrl: string,
  language: Language,
): string {
  return CHECKIN_MISSED_TEMPLATES[language]({ name, locationUrl });
}
