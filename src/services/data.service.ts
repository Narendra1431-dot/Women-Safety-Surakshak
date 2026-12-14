import type { CommunityPost } from '@/types/community.types';
import type { UnsafeArea } from '@/types/location.types';

export interface Law {
  id: string;
  title: string;
  shortDescription: string;
  fullContent: string;
  category: string;
  tags: string[];
  order: number;
  isPublished: boolean;
}

export interface SafetyTip {
  id: string;
  title: string;
  content: string;
  category: string;
  order: number;
  isPublished: boolean;
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  category: string;
  order: number;
  isPublished: boolean;
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  content: string;
  imageUrl: string;
  category: string;
  publishedAt: number;
  isPublished: boolean;
}

export const LAWS_DATA: Law[] = [
  {
    id: 'law_zero_fir',
    title: 'Zero FIR Right (BNS / BNSS Section 173)',
    shortDescription: 'File an FIR at any police station in India regardless of where the crime occurred.',
    fullContent:
      'Under Section 173 of the Bharatiya Nagarik Suraksha Sanhita (BNSS), any police station must register your First Information Report (FIR) even if the incident occurred outside its jurisdiction. The station will assign a Zero FIR number and transfer it to the appropriate station.',
    category: 'Police & FIR Rights',
    tags: ['Zero FIR', 'BNSS 173', 'Police Station', 'Mandatory'],
    order: 1,
    isPublished: true,
  },
  {
    id: 'law_stalking',
    title: 'Stalking & Cyber-Stalking (BNS Section 78 / IPC 354D)',
    shortDescription: 'Repeatedly following, contacting, or monitoring a woman online or in person is a punishable offence.',
    fullContent:
      'Following a woman, attempting to foster personal interaction despite clear disinterest, or monitoring her use of the internet, email, or electronic communication is punishable with up to 3 years imprisonment on first conviction and up to 5 years on subsequent convictions.',
    category: 'Personal Safety',
    tags: ['Stalking', 'Digital Safety', 'BNS 78', 'IPC 354D'],
    order: 2,
    isPublished: true,
  },
  {
    id: 'law_night_arrest',
    title: 'Protection Against Arrest After Sunset',
    shortDescription: 'Women cannot be arrested between sunset and sunrise without exceptional magistrate permission.',
    fullContent:
      'Under BNSS Section 43(5), no woman may be arrested after sunset and before sunrise except in exceptional circumstances, and only after a woman police officer obtains prior permission from a Judicial Magistrate of the first class.',
    category: 'Police & FIR Rights',
    tags: ['Arrest Rights', 'Woman Officer', 'Night Protection'],
    order: 3,
    isPublished: true,
  },
  {
    id: 'law_posh',
    title: 'POSH Act 2013 — Workplace Harassment',
    shortDescription: 'Every workplace with 10+ employees must have an Internal Complaints Committee (ICC).',
    fullContent:
      'The Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013 protects women across organised and unorganised sectors, including remote work, internships, and domestic work. Complaints can be filed within 3 months (extendable) with the ICC or Local Complaints Committee (LCC) via SHe-Box.',
    category: 'Workplace Rights',
    tags: ['POSH', 'ICC', 'SHe-Box', 'Workplace'],
    order: 4,
    isPublished: true,
  },
  {
    id: 'law_cyber',
    title: 'Non-Consensual Image Sharing (IT Act 66E / 67)',
    shortDescription: 'Capturing or publishing private images without consent carries strict criminal penalties.',
    fullContent:
      'Under Section 66E of the Information Technology Act and BNS Section 77 (voyeurism), capturing, publishing, or transmitting images of a private area without consent is punishable by up to 3 years imprisonment and fine. Report immediately at cybercrime.gov.in or dial 1930.',
    category: 'Digital Safety',
    tags: ['IT Act 66E', 'Voyeurism', 'Cyber Crime', '1930'],
    order: 5,
    isPublished: true,
  },
  {
    id: 'law_free_legal_aid',
    title: 'Free Legal Aid (NALSA Mandate)',
    shortDescription: 'Every woman in India is entitled to free legal representation regardless of income.',
    fullContent:
      'Under Section 12(c) of the Legal Services Authorities Act, 1987, every woman is eligible for free legal aid—including court fees, lawyer representation, and document drafting—through District and State Legal Services Authorities (DLSA / SLSA) or by calling 15100.',
    category: 'Legal Aid',
    tags: ['NALSA', 'Free Lawyer', '15100', 'Constitutional Right'],
    order: 6,
    isPublished: true,
  },
];

export const FAQS_DATA: Faq[] = [
  {
    id: 'faq_1',
    question: 'What happens when I trigger SOS in Women Safety?',
    answer:
      'A 5-second cancellable countdown starts so accidental taps can be aborted. Once confirmed, Women Safety captures your latest GPS link, prepares emergency alerts for your saved contacts, logs the event in Alert History, and optionally activates the loud siren.',
    category: 'SOS & Alerts',
    order: 1,
    isPublished: true,
  },
  {
    id: 'faq_2',
    question: 'What if the police station refuses to file my FIR?',
    answer:
      'Quote Zero FIR (BNSS Section 173). If an officer still refuses, you can submit your written complaint by registered post to the Superintendent of Police (SP) or Commissioner of Police, or call 112 / 181 to report the refusal.',
    category: 'Legal & Helplines',
    order: 2,
    isPublished: true,
  },
  {
    id: 'faq_3',
    question: 'How does Disguise Mode work?',
    answer:
      'Disguise Mode turns the app into a fully working calculator. Entering your 4-digit PIN and pressing "=" silently unlocks the full Women Safety safety dashboard.',
    category: 'Privacy & Disguise',
    order: 3,
    isPublished: true,
  },
  {
    id: 'faq_4',
    question: 'What is the difference between Safe Journey and Live Location?',
    answer:
      'Safe Journey sets a destination and ETA watchdog—if you miss your arrival deadline and grace window without marking yourself safe, your contacts are alerted. Live Location continuously broadcasts your live position link for a chosen duration (1–8 hours).',
    category: 'Tracking',
    order: 4,
    isPublished: true,
  },
  {
    id: 'faq_5',
    question: 'Which national helpline should I dial if unsure?',
    answer:
      'Dial 112 (Emergency Response Support System) for any police, fire, or medical emergency across India, 1091 for Women Helpline, 181 for 24x7 Mahila Helpline, or 1930 for Cyber Crime.',
    category: 'Legal & Helplines',
    order: 5,
    isPublished: true,
  },
];

export const SAFETY_TIPS_DATA: SafetyTip[] = [
  {
    id: 'tip_1',
    title: 'Share cab plate & live trip before boarding',
    content:
      'Photograph the cab/auto registration plate inside the vehicle and start Safe Journey with your ETA before the ride begins. Sit directly behind the driver when travelling alone.',
    category: 'Travel',
    order: 1,
    isPublished: true,
  },
  {
    id: 'tip_2',
    title: 'Use Fake Call to exit uncomfortable situations',
    content:
      'Schedule a 15-second or immediate Fake Call from Women Safety while walking past isolated stretches so it looks like someone expects you immediately nearby.',
    category: 'Travel',
    order: 2,
    isPublished: true,
  },
  {
    id: 'tip_3',
    title: 'Lock down location metadata on social posts',
    content:
      'Disable automatic EXIF location tagging in camera settings and avoid posting real-time check-ins at solo venues until after you leave.',
    category: 'Online',
    order: 3,
    isPublished: true,
  },
  {
    id: 'tip_4',
    title: 'Verify delivery and repair visitors at the door',
    content:
      'Keep safety chains latched, verify visitor identity via building intercom or app OTP before opening, and never confirm you live alone.',
    category: 'Home',
    order: 4,
    isPublished: true,
  },
  {
    id: 'tip_5',
    title: 'Document workplace incidents with timestamps',
    content:
      'Save screenshots, emails, and contemporaneous written notes of any harassment incidents. Even verbal incidents establish a clear timeline for the Internal Complaints Committee.',
    category: 'Workplace',
    order: 5,
    isPublished: true,
  },
];

const NOW = Date.now();

export const NEWS_DATA: NewsArticle[] = [
  {
    id: 'news_1',
    title: 'ERSS 112 integrates real-time caller location across 36 states and UTs',
    summary:
      'Emergency Response Support System upgrades automated caller-location routing to dispatch nearest PCR vans faster.',
    content:
      'The Ministry of Home Affairs confirmed that 112 Emergency Response Support System (ERSS) call centres now receive automated coordinate handoffs for faster dispatch in urban and highway corridors. Women can also trigger 112 via power-button shortcuts on supported phones.',
    imageUrl: '',
    category: 'Policy & Emergency',
    publishedAt: NOW - 1000 * 60 * 120,
    isPublished: true,
  },
  {
    id: 'news_2',
    title: 'Mumbai & Bengaluru expand Pink Patrol night beat near metro stations',
    summary:
      'Dedicated women police patrol units deployed at last-mile transit hubs between 8 PM and 2 AM.',
    content:
      'Transit police forces have added illuminated waiting bays, SOS panic pillars, and dedicated women constable beats outside major metro and suburban railway exits to make late-evening commutes safer.',
    imageUrl: '',
    category: 'Transit Safety',
    publishedAt: NOW - 1000 * 60 * 60 * 18,
    isPublished: true,
  },
  {
    id: 'news_3',
    title: 'National Cyber Helpline 1930 adds rapid takedown desk for deepfakes',
    summary:
      'Victims of non-consensual synthetic media can escalate complaints for priority platform removal.',
    content:
      'The Indian Cyber Crime Coordination Centre (I4C) announced a dedicated escalation workflow through 1930 and cybercrime.gov.in to issue expedited takedown notices for morphed imagery and online extortion.',
    imageUrl: '',
    category: 'Digital Safety',
    publishedAt: NOW - 1000 * 60 * 60 * 52,
    isPublished: true,
  },
];

export const INITIAL_UNSAFE_AREAS: UnsafeArea[] = [
  {
    id: 'ua_1',
    reportedBy: 'community_1',
    latitude: 19.0825,
    longitude: 72.8812,
    radiusMeters: 220,
    title: 'Unlit subway underpass near Kurla East',
    description: 'Streetlights out for 300m after 9 PM; avoid walking alone through the underpass.',
    category: 'poorly_lit',
    status: 'approved',
    pinColor: 'red',
    upvotes: 14,
    downvotes: 1,
    voterIds: [],
    createdAt: NOW - 1000 * 60 * 60 * 6,
  },
  {
    id: 'ua_2',
    reportedBy: 'community_2',
    latitude: 19.0691,
    longitude: 72.8725,
    radiusMeters: 180,
    title: 'Isolated service lane behind BKC plot',
    description: 'Very low foot traffic late evening; prefer the main arterial road.',
    category: 'isolated',
    status: 'pending',
    pinColor: 'orange',
    upvotes: 6,
    downvotes: 0,
    voterIds: [],
    createdAt: NOW - 1000 * 60 * 60 * 24,
  },
  {
    id: 'ua_3',
    reportedBy: 'community_3',
    latitude: 19.0785,
    longitude: 72.8672,
    radiusMeters: 250,
    title: 'Repeated catcalling outside bus terminus',
    description: 'Multiple reports of groups lingering near the dark corner exit after 8:30 PM.',
    category: 'harassment_reported',
    status: 'approved',
    pinColor: 'red',
    upvotes: 22,
    downvotes: 2,
    voterIds: [],
    createdAt: NOW - 1000 * 60 * 60 * 48,
  },
];

export const INITIAL_COMMUNITY_POSTS: CommunityPost[] = [
  {
    id: 'post_1',
    authorId: 'u_priya',
    authorName: 'Priya Nair',
    authorPhotoUrl: '',
    content:
      'Heads up for late commuters: Andheri West Skywalk lights near the south staircase are working again and police beat van is parked at Gate 2.',
    type: 'text',
    isAnonymous: false,
    locationUrl: null,
    imageUrl: null,
    city: 'Mumbai',
    state: 'Maharashtra',
    reportCount: 0,
    isHidden: false,
    createdAt: NOW - 1000 * 60 * 25,
  },
  {
    id: 'post_2',
    authorId: 'u_anon',
    authorName: 'Anonymous',
    authorPhotoUrl: '',
    content:
      'Sharing location pin for the unlit stretch near Dadar TT service road — please take the main signal crossing after 9 PM.',
    type: 'incident',
    isAnonymous: true,
    locationUrl: 'https://www.google.com/maps/place/19.0178,72.8478',
    imageUrl: null,
    city: 'Mumbai',
    state: 'Maharashtra',
    reportCount: 0,
    isHidden: false,
    createdAt: NOW - 1000 * 60 * 110,
  },
  {
    id: 'post_3',
    authorId: 'u_meera',
    authorName: 'Meera Kulkarni',
    authorPhotoUrl: '',
    content:
      'Looking for women carpool partners from Indiranagar Metro to Whitefield (9 AM morning shift). Verified office IDs only!',
    type: 'help_request',
    isAnonymous: false,
    locationUrl: null,
    imageUrl: null,
    city: 'Bengaluru',
    state: 'Karnataka',
    reportCount: 0,
    isHidden: false,
    createdAt: NOW - 1000 * 60 * 60 * 5,
  },
];
