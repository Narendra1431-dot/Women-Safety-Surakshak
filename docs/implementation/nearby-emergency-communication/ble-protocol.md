# BLE Protocol

- **Service UUID**: `6b8e5f10-4d3a-4e12-9f50-574f4d454e53`
- **GATT Characteristic UUID**: `6b8e5f11-4d3a-4e12-9f50-574f4d454e53` (Write/Read/Notify + CCCD `00002902-0000-1000-8000-00805f9b34fb`)
- **Primary `ADV_IND` Packet**:
  - 128-bit Service UUID (`18 bytes`)
  - Manufacturer Specific Data (`0x5352`, `"SR1|" + token.take(8)`, `12 bytes` — total `30 bytes <= 31 bytes`)
- **Scan Response (`SCAN_RSP`)**: `addServiceData(serviceUuid, "WS1|" + token.take(11))`
- **Privacy**: Never broadcasts phone numbers, IMEI, IMSI, account tokens, or GPS coordinates in BLE advertisements.
