import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const releaseMetaPath = path.join(root, 'src/constants/release.json');
const releaseApkPath = path.join(root, 'release-dist/Surakshak-v1.0-universal-release.apk');
const releaseShaPath = path.join(root, 'release-dist/Surakshak-v1.0-universal-release.apk.sha256');
const aabPath = path.join(root, 'android/app/build/outputs/bundle/release/app-release.aab');
const versionJsonPath = path.resolve(root, '../Surakshak-Android/version.json');
const pkgPath = path.join(root, 'package.json');

const meta = JSON.parse(fs.readFileSync(releaseMetaPath, 'utf8'));

if (fs.existsSync(versionJsonPath)) {
  const v = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));
  meta.versionName = `${v.major ?? 1}.${v.minor ?? 0}.${v.patch ?? 0}`;
  meta.versionCode = Number(v.versionCode ?? meta.versionCode ?? 1);
  meta.apkFileName = `Surakshak-v${meta.versionName}-universal-release.apk`;
} else if (fs.existsSync(pkgPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (pkg.version) {
    meta.versionName = pkg.version;
    meta.apkFileName = `Surakshak-v${meta.versionName}-universal-release.apk`;
  }
}

if (fs.existsSync(releaseApkPath)) {
  const buf = fs.readFileSync(releaseApkPath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  meta.apkSizeBytes = buf.length;
  meta.apkSha256 = sha256;
  meta.buildType = 'release';
  meta.releaseStatus = 'verified';
  meta.releaseDate = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(releaseShaPath, `${sha256} *Surakshak-v1.0-universal-release.apk\n`, 'utf8');
}

meta.aabAvailable = fs.existsSync(aabPath);

fs.writeFileSync(releaseMetaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
console.log(
  `Synced release metadata: v${meta.versionName} (${meta.versionCode}), size=${meta.apkSizeBytes}, sha256=${meta.apkSha256}, aab=${meta.aabAvailable}`,
);
