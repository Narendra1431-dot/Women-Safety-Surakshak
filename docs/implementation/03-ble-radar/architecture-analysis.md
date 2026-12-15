# Bug 03: Advanced BLE Radar System — Architecture Analysis

```
RadarScreen.tsx
  ├── RadarStatus.tsx (BT status, counts)
  ├── RadarDisplay.tsx
  │     ├── Category A: normal_bluetooth -> Grey Bluetooth blip (BT-XXXXXX)
  │     └── Category B: surakshak_user   -> Blue/Green Shield blip (WS-XXXXXXXX)
  └── NearbyParticipants.tsx
        ├── normal_bluetooth -> Anonymous details only (no Connect / no Messaging)
        └── surakshak_user   -> Request Connection -> Approve/Reject -> Consented Messaging / SOS
              │
              ▼  useRadarStore [src/stores/radar.store.ts]
              ├── SurakshakNative.startBleRadarScan / stopBleRadarScan
              ├── SurakshakNative.startBleAdvertising / stopBleAdvertising (GATT + CCCD 0x2902)
              └── SurakshakNative.sendBleRadarPacket (MTU + chunking + ACK| notification)
```
