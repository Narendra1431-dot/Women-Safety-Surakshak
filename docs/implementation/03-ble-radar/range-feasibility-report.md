# Bug 03: Advanced BLE Radar System — 50m to 100m Range Feasibility Report

## Hardware & Physics Reality
1. **Standard LE 1M PHY** (supported on all BLE devices): Typical indoor range is **10–30 m** (attenuated by walls/bodies); outdoor line-of-sight can reach **50–100 m** only in low-interference open areas.
2. **LE Coded PHY (Bluetooth 5.0+, API 26+)**: `S=2` (500 kbps, ~5 dB gain) and `S=8` (125 kbps, ~12 dB gain) improve obstructed/outdoor range, **but require hardware support on BOTH transmitter and receiver** (`BluetoothAdapter.isLeCodedPhySupported()`). Many budget/older Android phones lack Coded PHY extended advertising or primary Coded PHY scanning.
3. **Implementation**: `getBluetoothStatus()` now probes and reports `leCodedPhySupported` and `le2MPhySupported` honestly instead of claiming guaranteed 50–100 m range via `ScanSettings` alone.

## Field Range Measurements (5m – 100m)
- **Status**: **NOT TESTED** (`adb devices` reported 0 attached physical Android devices in this environment; field measurements at 5m, 10m, 20m, 30m, 50m, 75m, and 100m remain pending on physical hardware).
