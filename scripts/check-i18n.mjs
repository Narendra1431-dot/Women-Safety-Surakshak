import fs from 'node:fs';
import path from 'node:path';

const LOCALES_DIR = path.resolve(process.cwd(), 'src/i18n/locales');
const LANGS = ['en', 'te', 'hi', 'mr'];

function flatten(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flatten(v, key));
    } else {
      out[key] = String(v);
    }
  }
  return out;
}

const enRaw = JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, 'en.json'), 'utf8'));
const enFlat = flatten(enRaw);
let hasError = false;

for (const lang of LANGS) {
  const filePath = path.join(LOCALES_DIR, `${lang}.json`);
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const flat = flatten(parsed);
  const missing = Object.keys(enFlat).filter((k) => !(k in flat));
  const extra = Object.keys(flat).filter((k) => !(k in enFlat));
  const placeholderMismatch = Object.keys(enFlat).filter((k) => {
    const pEn = (enFlat[k].match(/\{\{[^}]+\}\}/g) || []).sort().join(',');
    const pLoc = ((flat[k] || '').match(/\{\{[^}]+\}\}/g) || []).sort().join(',');
    return pEn !== pLoc;
  });

  if (missing.length || extra.length || placeholderMismatch.length) {
    hasError = true;
    console.error(`[i18n] ${lang}: missing=${missing.length} extra=${extra.length} placeholderMismatch=${placeholderMismatch.length}`);
    if (missing.length) console.error('  missing:', missing);
    if (extra.length) console.error('  extra:', extra);
    if (placeholderMismatch.length) console.error('  placeholderMismatch:', placeholderMismatch);
  } else {
    console.log(`[i18n] ${lang}: OK (${Object.keys(flat).length} keys, 0 missing, 0 placeholder mismatches)`);
  }
}

if (hasError) {
  process.exit(1);
}
