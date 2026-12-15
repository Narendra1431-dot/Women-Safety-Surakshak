# Bug 03: Advanced BLE Radar System — Physical Device Test Report

- **ADB Status**: `adb devices` reported **0 attached physical Android devices** in this environment.
- **Physical Verification Status**: **PHYSICAL TESTING PENDING**
- **Pending On-Device Checks (Two Physical Android Phones)**:
  1. Mutual BLE discovery & advertising between Phone A and Phone B (`surakshak_user` blue/green Shield icon).
  2. Nearby non-Surakshak BLE device discovery (`normal_bluetooth` grey Bluetooth icon with anonymized `BT-XXXXXX` ID).
  3. Consent-based connection request -> Accept/Reject -> Authorized messaging.
  4. Emergency alert + GPS delivery & `ACK|` notification.
  5. 5m / 10m / 20m / 30m / 50m / 75m / 100m range measurements and battery drain observation.
