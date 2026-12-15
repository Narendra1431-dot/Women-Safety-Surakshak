# Bug 01: Fake Call — Architecture Analysis

## Dependency Flow
```
HomeScreen / App.tsx
  ├── FakeCallScheduler (callerName, callerNumber, delaySeconds, voiceGender)
  └── IncomingCallOverlay (visible, callerName, callerNumber, onAnswer, onDecline)
        ├── Global i18n (useTranslation -> i18n.language -> normalizeFakeCallLanguage)
        ├── sirenService.startRingtone / stopRingtone (Android RingtoneManager + volume)
        ├── sosAudioSuppressor (immediately ends Fake Call & audio if SOS activates)
        ├── fakecall.conversation.ts
        │     ├── requestOnlineFakeCallReply -> POST /api/fakecall/reply (3.5s timeout)
        │     └── generateNextCallerResponse (offline casual + safety state machine)
        └── speakFakeCallLine / stopFakeCallAudio
              ├── Android: SurakshakNative.speakText (pitch, voiceGender, rate, lang)
              │            SurakshakNative.startSpeechRecognition / stopSpeechRecognition
              │            SurakshakNative.setSpeakerphoneOn / releaseAudioResources
              └── Web: window.speechSynthesis / SpeechRecognition fallback
```

## Key Invariants Preserved
- Existing Zustand stores (`useSafetySettingsStore`, `useUserStore`, `useLocationStore`, `useRadarStore`) remain untouched.
- Existing `App.tsx` scheduling & `sosAudioSuppressor` wiring remain intact.
- No unrelated modules (`SOS`, `BLE Radar`, `Nearby Help`, `Safe Check-In`) were modified.
