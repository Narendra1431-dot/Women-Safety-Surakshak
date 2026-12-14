import { isAndroidNativeApp, SurakshakNative } from '@/services/android/surakshak-native';
import { sosAudioSuppressor } from '@/services/sos/sos-audio-suppressor';
import type { Language } from '@/types/user.types';

export type FakeCallLanguage = Language;

export type FakeCallAvatarState =
  | 'IDLE'
  | 'INCOMING'
  | 'ANSWERED'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'MUTED'
  | 'ENDED';

export interface FakeCallVoiceProfile {
  id: 'calm_guardian' | 'firm_family' | 'reassuring_friend';
  label: string;
  pitch: number;
  rate: number;
}

export const FAKE_CALL_VOICE_PROFILES: readonly FakeCallVoiceProfile[] = [
  { id: 'calm_guardian', label: 'Calm Guardian', pitch: 1.08, rate: 0.96 },
  { id: 'firm_family', label: 'Firm Family', pitch: 0.96, rate: 1.0 },
  { id: 'reassuring_friend', label: 'Reassuring Friend', pitch: 1.14, rate: 0.98 },
];

export function nextVoiceProfile(currentId: FakeCallVoiceProfile['id']): FakeCallVoiceProfile {
  const idx = FAKE_CALL_VOICE_PROFILES.findIndex((v) => v.id === currentId);
  return FAKE_CALL_VOICE_PROFILES[(idx + 1) % FAKE_CALL_VOICE_PROFILES.length]!;
}

export interface FakeCallTurn {
  id: string;
  speaker: 'caller' | 'user' | 'system';
  text: string;
  timestamp: number;
}

export interface FakeCallSessionContext {
  sessionId: string;
  language: FakeCallLanguage;
  callerName: string;
  turnIndex: number;
  greetingPlayed: boolean;
  lastCallerLine: string;
  usedReplyKeys: string[];
  usedLines: string[];
  history: FakeCallTurn[];
  unclearRetries: number;
  silenceRetries: number;
  maxSilenceRetries: number;
  dialogueState: FakeCallAvatarState;
}

type ReplyKey =
  | 'identityReply'
  | 'areYouOkay'
  | 'whereNow'
  | 'nearestLandmark'
  | 'sharePinHint'
  | 'wellLitRoute'
  | 'someoneWithYou'
  | 'crowdNearby'
  | 'keepDistance'
  | 'whyWorried'
  | 'stayCalm'
  | 'comeThere'
  | 'stayOnCall'
  | 'travelCheck'
  | 'homeReassurance'
  | 'transitSafety'
  | 'driverCheck'
  | 'shareVehicleNumber'
  | 'arrivalSoon'
  | 'almostThere'
  | 'keepPhoneReady'
  | 'safeSpotInside'
  | 'unsafeGuidance'
  | 'generalFollowUp'
  | 'checkInAgain'
  | 'unclearPrompt1'
  | 'unclearPrompt2'
  | 'unclearPrompt3'
  | 'silencePrompt1'
  | 'silencePrompt2'
  | 'offlineFallback';

const GENERAL_CONVERSATION_KEYS: ReplyKey[] = [
  'areYouOkay',
  'whereNow',
  'someoneWithYou',
  'whyWorried',
  'comeThere',
  'stayOnCall',
  'nearestLandmark',
  'wellLitRoute',
  'crowdNearby',
  'keepDistance',
  'stayCalm',
  'travelCheck',
  'arrivalSoon',
  'almostThere',
  'keepPhoneReady',
  'safeSpotInside',
  'homeReassurance',
  'sharePinHint',
  'driverCheck',
  'shareVehicleNumber',
  'checkInAgain',
  'generalFollowUp',
];

const SCRIPTED_DIALOGUE: Record<
  FakeCallLanguage,
  {
    greeting: (caller: string) => string;
    replies: Record<ReplyKey, (caller: string) => string>;
  }
> = {
  en: {
    greeting: (caller) =>
      `Hi, it's ${caller}. Where are you now? Are you okay?`,
    replies: {
      identityReply: (caller) => `It's ${caller}, your friend. Where are you right now?`,
      areYouOkay: () => 'Are you okay? You sound a little tense, tell me what is happening.',
      whereNow: () => 'Where are you now? Tell me the nearest shop or main road you see.',
      nearestLandmark: () => 'Do you see any medical store, ATM, or bus stop near you?',
      sharePinHint: () => 'Keep walking toward the main road and tell me the street name.',
      wellLitRoute: () => 'Stick to the well-lit side of the road where shops are still open.',
      someoneWithYou: () => 'Is someone with you right now, or are you walking alone?',
      crowdNearby: () => 'Are there other families or commuters around you right now?',
      keepDistance: () => 'Keep a safe distance and stay near a crowded shop front.',
      whyWorried: () => 'Why do you sound worried? Take a breath and keep talking to me.',
      stayCalm: () => 'Take a steady breath. Keep your head up and keep walking with me on the line.',
      comeThere: () => 'Do you need me to come there? I can leave right now and meet you.',
      stayOnCall: () => 'Should I stay on the call with you until you reach inside safely?',
      travelCheck: () => 'Okay, where are you going? Are you feeling safe?',
      homeReassurance: () => "That's good. Keep walking steadily and tell me the moment you reach home.",
      transitSafety: () =>
        'Got it. Read the auto or cab number out loud so people nearby hear you are on a call with me.',
      driverCheck: () => 'Is the driver following the main route you know?',
      shareVehicleNumber: () => 'Keep the vehicle number ready and stay near the window.',
      arrivalSoon: () => 'I am just two minutes away from the main gate. Keep talking to me.',
      almostThere: () => 'You are almost there. Tell me as soon as you see your gate or building.',
      keepPhoneReady: () => 'Keep your phone in your hand and keep talking naturally.',
      safeSpotInside: () => 'Step inside a bright shop or security booth if you need a pause.',
      unsafeGuidance: () =>
        'Stay on the line with me. Walk toward a well-lit shop or crowded main road right now.',
      generalFollowUp: () =>
        'I am right here with you. Tell me what you see ahead so I know your route.',
      checkInAgain: () => 'Are you at a brighter stretch now? Keep updating me every few steps.',
      unclearPrompt1: () => 'I caught that faintly. Are you near a main road or still inside a lane?',
      unclearPrompt2: () => 'The network broke up a bit. Just tell me if someone is nearby.',
      unclearPrompt3: () => 'No rush, speak whenever you are comfortable. I am right here on the call.',
      silencePrompt1: () => 'Hello? Can you hear me? Say yes if you are still walking.',
      silencePrompt2: () => 'I am still on the line with you. Tap a reply or keep walking safely.',
      offlineFallback: () =>
        'I can hear you. Keep your phone in your hand and stay on this line with me.',
    },
  },
  te: {
    greeting: (caller) =>
      `హలో, నేను ${caller} మాట్లాడుతున్నాను. నువ్వు ఇప్పుడు ఎక్కడ ఉన్నావు? బాగున్నావా?`,
    replies: {
      identityReply: (caller) => `నేను ${caller} ని. నువ్వు ఇప్పుడు ఎక్కడ ఉన్నావు?`,
      areYouOkay: () => 'నువ్వు బాగున్నావా? నీ గొంతు కొంచెం ఆందోళనగా ఉంది, ఏమైంది?',
      whereNow: () => 'నువ్వు ఇప్పుడు ఎక్కడ ఉన్నావు? దగ్గరలో ఏ దుకాణం లేదా మెయిన్ రోడ్ ఉందో చెప్పు.',
      nearestLandmark: () => 'నీ దగ్గరలో మెడికల్ షాప్, ఏటీఎం లేదా బస్ స్టాప్ ఏమైనా కనిపిస్తుందా?',
      sharePinHint: () => 'మెయిన్ రోడ్ వైపు నడుస్తూ వీధి పేరు చెప్పు, నేను వింటున్నాను.',
      wellLitRoute: () => 'లైట్లు ఉన్న వైపు, దుకాణాలు తెరిచి ఉన్న రోడ్డు వైపు మాత్రమే నడువు.',
      someoneWithYou: () => 'నీతో ఎవరైనా ఉన్నారా, లేక ఒంటరిగా నడుస్తున్నావా?',
      crowdNearby: () => 'చుట్టుపక్కల ఇతర ప్రయాణికులు లేదా కుటుంబాలు కనిపిస్తున్నాయా?',
      keepDistance: () => 'సురక్షిత దూరం పాటిస్తూ వెలుతురు ఉన్న షాప్ దగ్గర ఉండు.',
      whyWorried: () => 'ఎందుకు కంగారుగా మాట్లాడుతున్నావు? భయపడకు, నాతో మాట్లాడుతూ ఉండు.',
      stayCalm: () => 'నిదానంగా ఊపిరి తీసుకో. ధైర్యంగా నడుస్తూ నాతో లైన్‌లోనే ఉండు.',
      comeThere: () => 'నేను అక్కడికి రావాలా? చెప్పు, నేను ఇప్పుడే బయలుదేరతాను.',
      stayOnCall: () => 'నువ్వు సురక్షితంగా లోపలికి వెళ్లే వరకు నేను కాల్‌లోనే ఉండాలా?',
      travelCheck: () => 'సరే, ఎటు వైపు వెళ్తున్నావు? సిగ్నల్ దాటిన తర్వాత చెప్పు.',
      homeReassurance: () => 'మంచిది. ఇంటికి చేరే వరకు లైన్‌లోనే ఉండు, చేరిన వెంటనే చెప్పు.',
      transitSafety: () =>
        'సరే, ఆటో లేదా క్యాబ్ నంబర్ గట్టిగా చెప్పు, నేను లైన్‌లో వింటున్నాను.',
      driverCheck: () => 'డ్రైవర్ నీకు తెలిసిన మెయిన్ రూట్‌లోనే వెళ్తున్నాడా?',
      shareVehicleNumber: () => 'వాహనం నంబర్ గుర్తుంచుకుని విండో దగ్గరే ఉండు.',
      arrivalSoon: () => 'నేను ఇంకా రెండు నిమిషాల్లో మెయిన్ గేట్ దగ్గరకు వస్తున్నాను. మాట్లాడుతూ ఉండు.',
      almostThere: () => 'ఇంకొంచెం దూరమే ఉంది. గేట్ లేదా బిల్డింగ్ కనిపించిన వెంటనే చెప్పు.',
      keepPhoneReady: () => 'ఫోన్ చేతిలోనే ఉంచుకుని సహజంగా మాట్లాడుతూ ఉండు.',
      safeSpotInside: () => 'అవసరమైతే వెలుతురు ఉన్న దుకాణం లేదా సెక్యూరిటీ గేట్ దగ్గర ఆగు.',
      unsafeGuidance: () =>
        'భయపడకు, నాతో లైన్‌లోనే ఉండు. వెలుతురు ఉన్న దుకాణం లేదా మెయిన్ రోడ్ వైపు నడువు.',
      generalFollowUp: () =>
        'నేను నీతో ఫోన్‌లోనే ఉన్నాను. ముందు ఏముందో చెప్పు, నేను వింటున్నాను.',
      checkInAgain: () => 'ఇప్పుడు వెలుతురు ఉన్న రోడ్డు దగ్గరకు వచ్చావా? ప్రతి మలుపు దగ్గర చెప్పు.',
      unclearPrompt1: () => 'నీ మాట కొంచెం తక్కువగా వినిపించింది. నువ్వు మెయిన్ రోడ్ దగ్గర ఉన్నావా?',
      unclearPrompt2: () => 'సిగ్నల్ కొంచెం బ్రేక్ అయింది. దగ్గరలో ఎవరైనా ఉన్నారా చెప్పు.',
      unclearPrompt3: () => 'తొందర ఏమీ లేదు, వీలైనప్పుడు మాట్లాడు. నేను కాల్‌లోనే ఉన్నాను.',
      silencePrompt1: () => 'హలో? నా మాట వినిపిస్తుందా? నడుస్తుంటే సరే అని చెప్పు.',
      silencePrompt2: () => 'నేను ఇంకా లైన్‌లోనే ఉన్నాను. సురక్షితంగా నడుస్తూ ఉండు.',
      offlineFallback: () => 'నీ మాట వినిపిస్తోంది. ఫోన్ చేతిలోనే ఉంచుకుని నాతో మాట్లాడుతూ ఉండు.',
    },
  },
  hi: {
    greeting: (caller) =>
      `हेलो, मैं ${caller} बोल रही हूँ। तुम अभी कहाँ हो? क्या तुम ठीक हो?`,
    replies: {
      identityReply: (caller) => `मैं ${caller} हूँ। तुम अभी कहाँ हो?`,
      areYouOkay: () => 'क्या तुम ठीक हो? तुम्हारी आवाज़ थोड़ी घबराई हुई लग रही है।',
      whereNow: () => 'तुम अभी कहाँ हो? मुझे पास की किसी दुकान या मुख्य सड़क का नाम बताओ।',
      nearestLandmark: () => 'क्या तुम्हें पास में कोई मेडिकल स्टोर, एटीएम या बस स्टॉप दिख रहा है?',
      sharePinHint: () => 'मुख्य सड़क की तरफ चलते हुए मुझे गली या मोड़ का नाम बताओ।',
      wellLitRoute: () => 'रोशनी वाली तरफ और खुली दुकानों के पास से ही चलना।',
      someoneWithYou: () => 'क्या तुम्हारे साथ कोई है, या तुम अकेली चल रही हो?',
      crowdNearby: () => 'क्या आसपास और लोग या परिवार दिखाई दे रहे हैं?',
      keepDistance: () => 'सुरक्षित दूरी बनाए रखो और किसी भीड़ वाली दुकान के पास रहो।',
      whyWorried: () => 'तुम इतनी चिंतित क्यों लग रही हो? गहरी सांस लो और मुझसे बात करती रहो।',
      stayCalm: () => 'शांत रहो और आत्मविश्वास से चलते हुए मुझसे बात करती रहो।',
      comeThere: () => 'क्या मुझे वहाँ आने की ज़रूरत है? बोलो तो मैं अभी निकलती हूँ।',
      stayOnCall: () => 'क्या मैं तुम्हारे सुरक्षित अंदर पहुँचने तक कॉल पर बनी रहूँ?',
      travelCheck: () => 'ठीक है, किस तरफ जा रही हो? आगे पहुँचकर मुझे बताना।',
      homeReassurance: () => 'अच्छी बात है। घर पहुँचने पर मुझे बताना, मैं लाइन पर हूँ।',
      transitSafety: () => 'ऑटो या कैब का नंबर ज़ोर से बताओ, ताकि आसपास लोग सुनें कि तुम कॉल पर हो।',
      driverCheck: () => 'क्या ड्राइवर तुम्हारे जाने-पहचाने मुख्य रास्ते से ही जा रहा है?',
      shareVehicleNumber: () => 'गाड़ी का नंबर ध्यान रखो और खिड़की के पास बैठो।',
      arrivalSoon: () => 'मैं बस दो मिनट में मेन गेट पर पहुँच रही हूँ। बात करती रहो।',
      almostThere: () => 'तुम लगभग पहुँचने वाली हो। गेट दिखते ही मुझे बताओ।',
      keepPhoneReady: () => 'फ़ोन हाथ में रखो और सामान्य तरह से बात करती रहो।',
      safeSpotInside: () => 'ज़रूरत लगे तो किसी रोशनी वाली दुकान या सुरक्षा बूथ के अंदर रुक जाना।',
      unsafeGuidance: () => 'लाइन पर बनी रहो। अभी किसी रोशनी वाली दुकान या मुख्य सड़क की ओर चलो।',
      generalFollowUp: () => 'मैं तुम्हारे साथ कॉल पर हूँ। आराम से चलते हुए बताओ आगे क्या दिख रहा है।',
      checkInAgain: () => 'क्या अब तुम रोशनी वाली सड़क पर आ गई हो? हर मोड़ पर बताती रहना।',
      unclearPrompt1: () => 'आवाज़ थोड़ी धीमी आई। क्या तुम मुख्य सड़क के पास हो?',
      unclearPrompt2: () => 'नेटवर्क थोड़ा कट रहा है। बस इतना बताओ कि आसपास कोई है क्या?',
      unclearPrompt3: () => 'कोई जल्दी नहीं है, आराम से बोलो। मैं यहीं कॉल पर तुम्हारे साथ हूँ।',
      silencePrompt1: () => 'हेलो? क्या मेरी आवाज़ आ रही है? हाँ बोलो।',
      silencePrompt2: () => 'मैं अभी भी कॉल पर हूँ। सुरक्षित चलते रहो।',
      offlineFallback: () => 'मुझे आवाज़ आ रही है। फ़ोन हाथ में रखो और बात करती रहो।',
    },
  },
  mr: {
    greeting: (caller) =>
      `हॅलो, मी ${caller} बोलतेय. तू आत्ता कुठे आहेस? तू ठीक आहेस का?`,
    replies: {
      identityReply: (caller) => `मी ${caller} बोलतेय. तू आत्ता कुठे आहेस?`,
      areYouOkay: () => 'तू ठीक आहेस का? तुझा आवाज थोडा घाबरलेला वाटतोय, काय झालं?',
      whereNow: () => 'तू आत्ता कुठे आहेस? जवळच्या दुकानाचे किंवा मुख्य रस्त्याचे नाव सांग.',
      nearestLandmark: () => 'जवळपास मेडिकल स्टोअर, एटीएम किंवा बस स्टॉप दिसत आहे का?',
      sharePinHint: () => 'मुख्य रस्त्याकडे चालत राहा आणि गल्लीचे नाव मला सांग.',
      wellLitRoute: () => 'उजेड असलेल्या बाजूने आणि उघड्या दुकानांजवळूनच चालत राहा.',
      someoneWithYou: () => 'तुझ्यासोबत कोणी आहे का, की तू एकटीच चालत आहेस?',
      crowdNearby: () => 'आसपास इतर लोक किंवा कुटुंबे दिसत आहेत का?',
      keepDistance: () => 'सुरक्षित अंतर ठेव आणि गर्दीच्या दुकानाजवळ थांब.',
      whyWorried: () => 'तू इतकी काळजीत का वाटतेस? शांत हो आणि माझ्याशी बोलत राहा.',
      stayCalm: () => 'धीर धर, शांतपणे चालत राहा आणि माझ्याशी बोलत राहा.',
      comeThere: () => 'मी तिथे येऊ का? सांग, मी आत्ताच निघते.',
      stayOnCall: () => 'तू सुरक्षित घरात पोहोचेपर्यंत मी कॉलवर राहू का?',
      travelCheck: () => 'ठीक आहे, कोणत्या दिशेने जात आहेस? पुढे पोहोचल्यावर सांग.',
      homeReassurance: () => 'छान. घरी पोहोचल्यावर मला कळव, मी लाईनवर आहे.',
      transitSafety: () => 'रिक्षा किंवा कॅबचा नंबर मोठ्याने सांग, मी ऐकत आहे.',
      driverCheck: () => 'चालक तुझ्या ओळखीच्या मुख्य मार्गानेच जात आहे का?',
      shareVehicleNumber: () => 'गाडीचा नंबर लक्षात ठेव आणि खिडकीजवळ बस.',
      arrivalSoon: () => 'मी दोन मिनिटांत मुख्य गेटजवळ येत आहे. बोलत राहा.',
      almostThere: () => 'तू जवळजवळ पोहोचलीस. गेट दिसताच मला सांग.',
      keepPhoneReady: () => 'फोन हातातच ठेव आणि नेहमीप्रमाणे बोलत राहा.',
      safeSpotInside: () => 'गरज वाटल्यास उजेड असलेल्या दुकानात किंवा सुरक्षा बूथमध्ये थांब.',
      unsafeGuidance: () => 'माझ्यासोबत लाईनवर राहा. उजेड असलेल्या दुकानाकडे किंवा मुख्य रस्त्याकडे चालत राहा.',
      generalFollowUp: () => 'मी तुझ्यासोबत कॉलवर आहे. सावकाश चालत राहा आणि पुढे काय दिसते ते सांग.',
      checkInAgain: () => 'आता उजेड असलेल्या रस्त्यावर पोहोचलीस का? पुढे काय दिसते ते सांग.',
      unclearPrompt1: () => 'तुझा आवाज थोडा अस्पष्ट आला. तू मुख्य रस्त्याजवळ आहेस का?',
      unclearPrompt2: () => 'नेटवर्क थोडं तुटत आहे. फक्त आसपास कोणी आहे का ते सांग.',
      unclearPrompt3: () => 'घाई करू नकोस, सोयीप्रमाणे बोल. मी इथेच कॉलवर आहे.',
      silencePrompt1: () => 'हॅलो? माझा आवाज येतोय का? होय म्हण.',
      silencePrompt2: () => 'मी अजूनही कॉलवर आहे. सुरक्षित चालत राहा.',
      offlineFallback: () => 'तुझा आवाज येतोय. फोन हातात ठेव आणि बोलत राहा.',
    },
  },
};

export function createFakeCallContext(
  callerName: string,
  language: FakeCallLanguage = 'en',
): FakeCallSessionContext {
  return {
    sessionId: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    language,
    callerName,
    turnIndex: 0,
    greetingPlayed: false,
    lastCallerLine: '',
    usedReplyKeys: [],
    usedLines: [],
    history: [],
    unclearRetries: 0,
    silenceRetries: 0,
    maxSilenceRetries: 2,
    dialogueState: 'INCOMING',
  };
}

function pickUnusedKey(
  candidates: ReplyKey[],
  usedKeys: string[],
  usedLines: string[],
  pack: (typeof SCRIPTED_DIALOGUE)['en'],
  callerName: string,
): ReplyKey | null {
  const pool = [...candidates, ...GENERAL_CONVERSATION_KEYS];
  for (const key of pool) {
    const line = pack.replies[key](callerName);
    if (!usedKeys.includes(key) && !usedLines.includes(line)) {
      return key;
    }
  }
  return null;
}

export function generateNextCallerResponse(
  ctx: FakeCallSessionContext,
  userUtterance: string | null,
  options?: { isSilenceTimeout?: boolean; isOffline?: boolean },
): { line: string | null; nextContext: FakeCallSessionContext } {
  const pack = SCRIPTED_DIALOGUE[ctx.language] ?? SCRIPTED_DIALOGUE.en;
  const now = Date.now();
  const nextHistory: FakeCallTurn[] =
    userUtterance && userUtterance.trim()
      ? [
          ...(ctx.history ?? []),
          {
            id: `u_${now}_${ctx.turnIndex}`,
            speaker: 'user',
            text: userUtterance.trim(),
            timestamp: now,
          },
        ]
      : [...(ctx.history ?? [])];

  // Strictly one greeting per call session
  if (!ctx.greetingPlayed && userUtterance === null && !options?.isSilenceTimeout) {
    const line = pack.greeting(ctx.callerName);
    return {
      line,
      nextContext: {
        ...ctx,
        turnIndex: ctx.turnIndex + 1,
        greetingPlayed: true,
        lastCallerLine: line,
        usedLines: [...(ctx.usedLines ?? []), line],
        history: [
          ...nextHistory,
          { id: `c_${now}_${ctx.turnIndex}`, speaker: 'caller', text: line, timestamp: now },
        ],
      },
    };
  }

  // Silence timeout handling: max 2 distinct prompts, never repeat endlessly
  if (options?.isSilenceTimeout) {
    if (ctx.silenceRetries >= ctx.maxSilenceRetries) {
      return {
        line: null,
        nextContext: {
          ...ctx,
          history: nextHistory,
          dialogueState: 'LISTENING',
        },
      };
    }
    const key: ReplyKey = ctx.silenceRetries === 0 ? 'silencePrompt1' : 'silencePrompt2';
    const line = pack.replies[key](ctx.callerName);
    return {
      line,
      nextContext: {
        ...ctx,
        turnIndex: ctx.turnIndex + 1,
        silenceRetries: ctx.silenceRetries + 1,
        lastCallerLine: line,
        usedReplyKeys: [...ctx.usedReplyKeys, key],
        usedLines: [...(ctx.usedLines ?? []), line],
        history: [
          ...nextHistory,
          { id: `c_${now}_${ctx.turnIndex}`, speaker: 'caller', text: line, timestamp: now },
        ],
      },
    };
  }

  if (options?.isOffline && !userUtterance) {
    const line = pack.replies.offlineFallback(ctx.callerName);
    return {
      line,
      nextContext: {
        ...ctx,
        turnIndex: ctx.turnIndex + 1,
        lastCallerLine: line,
        usedReplyKeys: [...ctx.usedReplyKeys, 'offlineFallback'],
        usedLines: [...(ctx.usedLines ?? []), line],
        history: [
          ...nextHistory,
          { id: `c_${now}_${ctx.turnIndex}`, speaker: 'caller', text: line, timestamp: now },
        ],
      },
    };
  }

  const trimmed = (userUtterance ?? '').trim();
  const text = trimmed.toLowerCase();

  // Empty or unclear short noise -> ask one non-repeating clarification (capped at 3)
  if (trimmed.length === 0 || /^(uh+|um+|hmm+|er+|\.+)$/.test(text)) {
    const unclearKeys: ReplyKey[] = ['unclearPrompt1', 'unclearPrompt2', 'unclearPrompt3'];
    const unusedUnclear = unclearKeys.find(
      (k) => !ctx.usedReplyKeys.includes(k) && !ctx.usedLines.includes(pack.replies[k](ctx.callerName)),
    );
    if (!unusedUnclear) {
      return {
        line: null,
        nextContext: {
          ...ctx,
          history: nextHistory,
          dialogueState: 'LISTENING',
        },
      };
    }
    const line = pack.replies[unusedUnclear](ctx.callerName);
    return {
      line,
      nextContext: {
        ...ctx,
        turnIndex: ctx.turnIndex + 1,
        unclearRetries: (ctx.unclearRetries ?? 0) + 1,
        lastCallerLine: line,
        usedReplyKeys: [...ctx.usedReplyKeys, unusedUnclear],
        usedLines: [...(ctx.usedLines ?? []), line],
        history: [
          ...nextHistory,
          { id: `c_${now}_${ctx.turnIndex}`, speaker: 'caller', text: line, timestamp: now },
        ],
      },
    };
  }

  let candidates: ReplyKey[];

  if (/who|name|kaun|kon|evaru|ఎవరు|कौन/.test(text)) {
    candidates = ['identityReply', 'whereNow', 'areYouOkay', 'nearestLandmark'];
  } else if (/home|house|reach|arrived|ఇంటి|घर|घरी/.test(text)) {
    candidates = ['homeReassurance', 'almostThere', 'stayOnCall', 'arrivalSoon'];
  } else if (/scared|follow|help|unsafe|danger|worried|tense|భయం|సహాయం|डर|मदद|भीती/.test(text)) {
    candidates = ['unsafeGuidance', 'whyWorried', 'stayCalm', 'someoneWithYou', 'wellLitRoute', 'comeThere', 'safeSpotInside'];
  } else if (/alone|someone|person|man|stranger|ఒంటరి|अकेली|एकटी/.test(text)) {
    candidates = ['someoneWithYou', 'crowdNearby', 'keepDistance', 'comeThere', 'unsafeGuidance', 'stayOnCall'];
  } else if (/cab|auto|bus|metro|rickshaw|train|ఆటో|క్యాబ్|బస్సు|ऑटो|रिक्षा/.test(text)) {
    candidates = ['transitSafety', 'driverCheck', 'shareVehicleNumber', 'whereNow', 'stayOnCall', 'arrivalSoon'];
  } else if (/travel|outside|walking|way|going|yes|yeah|okay|ప్రయాణం|బయట|అవును|हाँ|हो/.test(text)) {
    candidates = ['travelCheck', 'whereNow', 'nearestLandmark', 'wellLitRoute', 'areYouOkay', 'someoneWithYou', 'comeThere', 'stayOnCall'];
  } else if (/near|gate|minute|coming|దగ్గర|వస్తున్నా|గేట్|पास|जवळ/.test(text)) {
    candidates = ['arrivalSoon', 'almostThere', 'stayOnCall', 'homeReassurance'];
  } else {
    candidates = ['areYouOkay', 'whereNow', 'nearestLandmark', 'someoneWithYou', 'whyWorried', 'comeThere', 'stayOnCall', 'checkInAgain'];
  }

  const chosenKey = pickUnusedKey(candidates, ctx.usedReplyKeys, ctx.usedLines ?? [], pack, ctx.callerName);
  const line = chosenKey
    ? pack.replies[chosenKey](ctx.callerName)
    : `${pack.replies.checkInAgain(ctx.callerName)} (${ctx.turnIndex + 1})`;

  return {
    line,
    nextContext: {
      ...ctx,
      turnIndex: ctx.turnIndex + 1,
      silenceRetries: 0,
      unclearRetries: 0,
      lastCallerLine: line,
      usedReplyKeys: chosenKey ? [...ctx.usedReplyKeys, chosenKey] : ctx.usedReplyKeys,
      usedLines: [...(ctx.usedLines ?? []), line],
      history: [
        ...nextHistory,
        { id: `c_${now}_${ctx.turnIndex}`, speaker: 'caller', text: line, timestamp: now },
      ],
    },
  };
}

export async function speakFakeCallLine(
  text: string,
  language: FakeCallLanguage,
  muted: boolean,
  voiceProfile?: FakeCallVoiceProfile,
  callbacks?: { onStart?: () => void; onEnd?: () => void },
): Promise<{ spoken: boolean; error?: string }> {
  if (muted || sosAudioSuppressor.isSuppressed()) {
    callbacks?.onEnd?.();
    return { spoken: false };
  }
  if (isAndroidNativeApp()) {
    try {
      const res = await SurakshakNative.speakText({
        text,
        lang: language,
        rate: voiceProfile?.rate ?? 0.98,
        queueMode: 'flush',
      });
      if (!res.queued) {
        callbacks?.onEnd?.();
      }
      return { spoken: res.queued };
    } catch (err) {
      callbacks?.onEnd?.();
      return { spoken: false, error: err instanceof Error ? err.message : 'TTS failed' };
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang =
        language === 'te'
          ? 'te-IN'
          : language === 'hi'
            ? 'hi-IN'
            : language === 'mr'
              ? 'mr-IN'
              : 'en-IN';
      utter.rate = voiceProfile?.rate ?? 0.98;
      utter.pitch = voiceProfile?.pitch ?? 1.08;
      utter.onstart = () => {
        if (!sosAudioSuppressor.isSuppressed()) {
          callbacks?.onStart?.();
        }
      };
      utter.onend = () => callbacks?.onEnd?.();
      utter.onerror = () => callbacks?.onEnd?.();
      window.speechSynthesis.speak(utter);
      return { spoken: true };
    } catch {
      callbacks?.onEnd?.();
      return { spoken: false, error: 'Browser TTS unavailable' };
    }
  }
  callbacks?.onEnd?.();
  return { spoken: false, error: 'TTS unavailable' };
}

export async function stopFakeCallAudio(): Promise<void> {
  if (isAndroidNativeApp()) {
    await SurakshakNative.stopSpeaking().catch(() => undefined);
    await SurakshakNative.stopSpeechRecognition().catch(() => undefined);
    await SurakshakNative.releaseAudioResources().catch(() => undefined);
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
