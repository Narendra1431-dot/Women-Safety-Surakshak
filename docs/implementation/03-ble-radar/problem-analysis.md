# Bug 03: Advanced BLE Radar System — Problem Analysis

## Objective
Upgrade the Surakshak BLE Radar to reliably discover and distinguish **Category A (Normal Bluetooth LE devices)** and **Category B (verified Surakshak Users)**, enforce explicit consent-based connections/messaging, report LE Coded PHY hardware capability honestly, protect battery/privacy, and preserve Bug 01 (Fake Call), Bug 02 (Global Multilingual System), SOS, and Nearby Help.

## Identified Gaps
1. **No Normal Bluetooth vs Surakshak User Classification**: `startBleRadarScan` filtered out all non-Surakshak BLE advertisements, and `RadarDisplay` / `NearbyParticipants` had no grey Normal Bluetooth classification.
2. **No Explicit Consent Guard for Direct Messaging**: `RadarStore` lacked a `sendConsentedPeerMessage` guard blocking `normal_bluetooth` and unconsented (`!consentApproved`) peers.
3. **No LE Coded PHY Capability Reporting**: `getBluetoothStatus` did not report `leCodedPhySupported` / `le2MPhySupported` for 50–100m hardware feasibility diagnostics.
4. **Unthrottled Scan Callbacks**: Every duplicate scan packet emitted an event across the Capacitor bridge, risking unnecessary React re-renders and battery drain.
