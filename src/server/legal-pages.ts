import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Public /privacy and /terms pages for Play Console verification.
 * Content mirrors the in-app localized legal information (src/i18n/locales/*.json,
 * `legal.*` keys and the Privacy Policy & Terms card in InfoHubScreen) and describes
 * only the data practices that actually exist in the codebase. No legal guarantees
 * are claimed and no legal approval is asserted.
 */

const PAGE_STYLE = `
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 760px; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.6; color: #1c1917; }
  h1 { font-size: 1.5rem; } h2 { font-size: 1.15rem; margin-top: 1.75rem; }
  footer { margin-top: 3rem; font-size: 0.8rem; color: #78716c; border-top: 1px solid #e7e5e4; padding-top: 1rem; }
  a { color: #9f1239; }
`;

export const PRIVACY_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Surakshak — Privacy Policy</title>
<style>${PAGE_STYLE}</style>
</head>
<body>
<h1>Surakshak — Privacy Policy</h1>
<p>Last updated: 2026-12-15 · App: Surakshak (com.surakshak.womensafety)</p>

<h2>What we collect and why</h2>
<ul>
  <li><strong>Location (GPS)</strong> — used to attach a map link to SOS alerts, to find nearby police/hospital/pharmacy help, and to compute an approximate (~1 km) area for community incident posts. Location is only sent when you trigger a safety feature or grant consent for that feature.</li>
  <li><strong>Emergency contacts</strong> — names and phone numbers you enter, used solely to send SOS SMS and place SOS calls.</li>
  <li><strong>Device battery/health status</strong> — included in SOS telemetry so contacts know how urgent the situation is.</li>
  <li><strong>Audio / incident evidence</strong> — recorded only when you explicitly start a safety workflow that captures it. Stored on-device and attached to incident reports only with your consent.</li>
  <li><strong>Bluetooth (BLE)</strong> — Safety Radar uses rotating anonymous temporary IDs (WS-XXXXXXXX) to discover other participating Surakshak users. Your real identity and precise location are never broadcast over BLE; location is shared only if you enable "Share My Location".</li>
  <li><strong>Emergency communication events</strong> — SOS event records (status, SMS outcomes) and Safe Check-In sessions/escalations are stored per verified account so you can review your history.</li>
  <li><strong>Community incident reports</strong> — published only with your explicit consent, showing only an approximate ~1 km area and (for anonymous posts) no account identifier. Exact GPS coordinates, media, and personal identity are not published.</li>
</ul>

<h2>What we never collect</h2>
<p>We never collect IMEI, IMSI, SIM serial number, MAC address, or Advertising ID. SOS alerts identify you only through a random app-generated Surakshak installation ID.</p>

<h2>Storage and providers</h2>
<ul>
  <li><strong>On-device</strong>: contacts, settings, cached nearby-help results, incident drafts and evidence remain on your phone by default. Cloud sync of sensitive categories is opt-in per category.</li>
  <li><strong>Google Firebase</strong>: authentication (email sign-in) and, when you opt in, cloud sync of selected settings. SOS/community backend records are stored per account under Firebase/Cloudflare infrastructure.</li>
  <li><strong>Google Places API / OpenStreetMap (Overpass)</strong>: used to answer "Nearby Help" queries; queries include an approximate location needed to find places.</li>
  <li><strong>Google Gemini</strong>: optional Fake Call conversational replies when the feature is used online.</li>
</ul>

<h2>Retention and deletion</h2>
<p>Local data stays on your device until you clear app data or delete it in the app. In-app account deletion (Settings → Delete Account) deletes your Firebase authentication account. SOS/community backend records retained under your account are no longer attributable to a live account after deletion; you may also contact the developer to request removal of remaining server-side records.</p>

<h2>Third-party disclosure</h2>
<p>Your data is not sold. Emergency SMS/call content is delivered by your mobile carrier as a normal SMS/call. The providers listed above receive only the minimum data needed to operate the feature you invoked.</p>

<p>This policy describes intended behavior of the app; it is provided without claim of legal approval. Emergency features supplement — and do not replace — official emergency services (112 in India).</p>

<footer>Surakshak Women Safety · <a href="/terms">Terms of Service</a></footer>
</body>
</html>`;

export const TERMS_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Surakshak — Terms of Service</title>
<style>${PAGE_STYLE}</style>
</head>
<body>
<h1>Surakshak — Terms of Service</h1>
<p>Last updated: 2026-12-15 · App: Surakshak (com.surakshak.womensafety)</p>

<h2>1. Purpose</h2>
<p>Surakshak is a personal safety app: SOS alerts to your chosen emergency contacts, Nearby Help discovery, Safety Radar (BLE mesh), Safe Check-In, incident reporting and a community safety feed. These features <strong>supplement — and do not replace — official emergency services</strong>. In a life-threatening emergency, always call 112 (India) or your local emergency number.</p>

<h2>2. Emergency features depend on your device and network</h2>
<p>Automated SMS and call features require Android SMS/Phone permissions, a SIM with credit/coverage, and location services for GPS content. If the network, permissions, or battery restrictions prevent delivery, Surakshak cannot guarantee an alert reaches your contacts. Battery-optimization guidance is provided in-app for this reason.</p>

<h2>3. Your responsibilities</h2>
<ul>
  <li>Enter accurate emergency contact numbers and verify they are reachable.</li>
  <li>Grant required permissions (Location, Nearby Devices/Bluetooth, Notifications, Phone, SMS, Microphone) for the features you use.</li>
  <li>Only publish community incident reports that are truthful and lawful. Community posts are moderated (helpful/outdated/report counters; posts hidden after 3 reports).</li>
  <li>Do not misuse Radar or messaging to harass others; connection and messaging require consent from both users.</li>
</ul>

<h2>4. Community content</h2>
<p>Community incident reports are user-generated. Published posts show an approximate area only and may be anonymous. We moderate via user reports but do not verify every report; no accuracy guarantee is given for community content.</p>

<h2>5. Accounts and deletion</h2>
<p>Cloud features require a Surakshak (Firebase email) account. You can delete your account from within the app (Settings → Delete Account). Sensitive data categories only leave your device if you explicitly opt in per category.</p>

<h2>6. No warranty</h2>
<p>The app is provided "as is" without warranties of any kind. To the maximum extent permitted by law, the developer is not liable for missed alerts, SMS/call failures, inaccurate location, or outcomes of relying on the app during an emergency.</p>

<h2>7. Changes</h2>
<p>Terms may be updated with app releases; the in-app legal card and this page will reflect the current version.</p>

<footer>Surakshak Women Safety · <a href="/privacy">Privacy Policy</a></footer>
</body>
</html>`;

export function legalPagesFromDisk(): { privacy: string | null; terms: string | null } {
  try {
    const dir = path.resolve(process.cwd(), 'public');
    return {
      privacy: readFileSync(path.join(dir, 'privacy.html'), 'utf8'),
      terms: readFileSync(path.join(dir, 'terms.html'), 'utf8'),
    };
  } catch {
    return { privacy: null, terms: null };
  }
}
