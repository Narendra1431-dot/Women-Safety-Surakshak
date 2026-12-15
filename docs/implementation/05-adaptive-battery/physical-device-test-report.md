# Bug 5: Smart Adaptive Battery Management — Physical Device Test Report

- **ADB Status**: `adb devices` reported **0 attached physical Android devices** in this environment.
- **Physical Verification Status**: **PHYSICAL VERIFICATION PENDING**
- **Pending On-Device Checks**:
  1. Battery %, charging/unplugging, and `isPowerSaveMode` transitions at `80%`, `30%`, `15%`.
  2. SOS activation at `<= 15%` overriding into `Emergency Priority`.
  3. Doze / App Standby (`adb shell dumpsys deviceidle force-idle`) & BLE Radar scan behavior.
  4. Comparable battery drain measurements across Normal vs Adaptive vs Battery Saver profiles.
