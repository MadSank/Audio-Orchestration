// Play Store checks for the SAICS app, before an upload. Our own list, written from the published
// Play policies that mjmirza/app-store-compliance's guard also covers (none of its code is used).
// Run from app/: node tools/play-check.mjs   (after `npx expo prebuild` and a release manifest
// merge it also reads the merged manifest). Exit 1 on any FAIL; WARNs are for the owner to judge.
import fs from "node:fs";
import path from "node:path";

const app = path.resolve(import.meta.dirname, "..");
const read = (p) => (fs.existsSync(path.join(app, p)) ? fs.readFileSync(path.join(app, p), "utf8") : "");
const out = [];
const fail = (id, msg) => out.push(["FAIL", id, msg]);
const warn = (id, msg) => out.push(["WARN", id, msg]);

const config = JSON.parse(read("app.json")).expo;
const android = config.android ?? {};
const moduleManifest = read("modules/saics-player/android/src/main/AndroidManifest.xml");
const mergedPath = (() => {
  const base = path.join(app, "android/app/build/intermediates/merged_manifest/release");
  if (!fs.existsSync(base)) return null;
  for (const d of fs.readdirSync(base, { recursive: true })) if (String(d).endsWith("AndroidManifest.xml")) return path.join(base, String(d));
  return null;
})();
const merged = mergedPath ? fs.readFileSync(mergedPath, "utf8") : "";
const manifests = merged || moduleManifest + read("android/app/src/main/AndroidManifest.xml");
// Permissions actually requested (a tools:node="remove" line takes one out).
const perms = new Set([...manifests.matchAll(/<uses-permission[^>]*android:name="([^"]+)"(?![^>]*tools:node="remove")[^>]*>/g)].map((m) => m[1].replace("android.permission.", "")));

// 1. Permissions Play restricts or that need a declaration.
const banned = ["MANAGE_EXTERNAL_STORAGE", "QUERY_ALL_PACKAGES", "SYSTEM_ALERT_WINDOW", "READ_SMS", "SEND_SMS", "RECEIVE_SMS", "READ_CALL_LOG", "WRITE_CALL_LOG", "READ_CONTACTS", "WRITE_CONTACTS", "GET_ACCOUNTS", "ACCESS_BACKGROUND_LOCATION", "ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO", "BIND_ACCESSIBILITY_SERVICE", "com.google.android.gms.permission.AD_ID"];
for (const p of banned) if (perms.has(p)) fail("PERMISSION", `${p} is requested; Play restricts it and SAICS doesn't need it`);
if (perms.has("WRITE_EXTERNAL_STORAGE")) fail("PERMISSION", "WRITE_EXTERNAL_STORAGE is requested; SAICS never writes the music");
if (perms.has("REQUEST_IGNORE_BATTERY_OPTIMIZATIONS")) fail("BATTERY", "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS is back: the owner chose Spotify's way (2026-12-08), the helmet screen opens SAICS's battery settings instead");

// 2. Foreground service: typed, with its permission.
const services = [...manifests.matchAll(/<service[\s\S]*?(?:\/>|<\/service>)/g)].map((m) => m[0]);
for (const s of services) {
  const name = /android:name="([^"]+)"/.exec(s)?.[1] ?? "?";
  if (!/PlaybackService/.test(name)) continue;
  if (!/foregroundServiceType="mediaPlayback"/.test(s)) fail("FGS", `${name} has no foregroundServiceType="mediaPlayback"`);
}
if (!perms.has("FOREGROUND_SERVICE_MEDIA_PLAYBACK")) fail("FGS", "FOREGROUND_SERVICE_MEDIA_PLAYBACK is missing");
if (/foregroundServiceType="specialUse"/.test(manifests) && !/PROPERTY_SPECIAL_USE_FGS_SUBTYPE/.test(manifests)) fail("FGS", "a specialUse service without its subtype property");

// 3. Target SDK (Play: 36 or newer for new apps and updates).
const catalog = read("node_modules/react-native/gradle/libs.versions.toml");
const target = Number(/targetSdkVersion\s*=?\s*(\d+)/.exec(read("android/app/build.gradle"))?.[1] ?? /^targetSdk\s*=\s*"(\d+)"/m.exec(catalog)?.[1] ?? 0);
const mergedTarget = Number(/android:targetSdkVersion="(\d+)"/.exec(merged)?.[1] ?? 0);
const t = mergedTarget || target;
if (!t) warn("TARGET-SDK", "couldn't find the target SDK; merge the release manifest and run again");
else if (t < 36) fail("TARGET-SDK", `target SDK ${t}; Play needs 36 or newer`);

// 4. Backups, debuggable, cleartext, R8.
if (android.allowBackup !== false && !/dataExtractionRules/.test(manifests)) fail("BACKUP", "allowBackup is on without data extraction rules");
if (/android:debuggable="true"/.test(merged)) fail("DEBUGGABLE", "the release manifest is debuggable");
if (/usesCleartextTraffic="true"/.test(merged)) fail("CLEARTEXT", "the release manifest allows cleartext traffic");
if (!/android\.enableMinifyInReleaseBuilds=true/.test(read("android/gradle.properties")) && !/minifyEnabled\s+true/.test(read("android/app/build.gradle"))) warn("R8", "release builds aren't minified (android.enableMinifyInReleaseBuilds)");

// 5. Signing: never the debug key on Play.
if (!/signingConfig project\.hasProperty\('SAICS_UPLOAD_STORE_FILE'\) \? signingConfigs\.release/.test(read("android/app/build.gradle"))) fail("SIGNING", "the release build isn't signed with the upload key (plugins/withReleaseSigning.js)");

// 6. 64-bit native code alongside 32-bit.
const abis = /reactNativeArchitectures=(.*)/.exec(read("android/gradle.properties"))?.[1] ?? "";
if (abis.includes("armeabi-v7a") && !abis.includes("arm64-v8a")) fail("ABI", "32-bit ARM without 64-bit");
if (/\bx86\b/.test(abis) && !abis.includes("x86_64")) fail("ABI", "x86 without x86_64");

// 7. Privacy: a policy in the app, a reason before each permission, no trackers.
if (!read("src/app/privacy.tsx")) fail("PRIVACY", "no privacy screen in the app");
if (!/PermissionsAndroid\.requestMultiple/.test(read("src/screens/Welcome.tsx"))) fail("RATIONALE", "permissions aren't asked from the first-run explanation (src/screens/Welcome.tsx)");
const deps = Object.keys({ ...JSON.parse(read("package.json")).dependencies });
for (const d of deps) if (/analytics|firebase|admob|appsflyer|adjust|facebook|sentry|amplitude|mixpanel|segment/i.test(d)) fail("TRACKING", `${d} would need declaring in Data safety`);

// The store form links to the website's page, so that page must cover the phone app too.
const webPolicy = read("../desktop/public/privacy.html");
if (!/on your phone/i.test(webPolicy)) fail("PRIVACY", "desktop/public/privacy.html doesn't cover the phone app, and the store form links to it");
if (!/href="https:\/\/github\.com\/[^"]+\/issues"/.test(webPolicy)) fail("PRIVACY", "desktop/public/privacy.html gives no link to reach the developer");
for (const [name, text] of [["src/app/privacy.tsx", read("src/app/privacy.tsx")], ["privacy.html", webPolicy]]) {
  if (!/songs you (have )?played/i.test(text)) fail("PRIVACY", `${name} doesn't say the app keeps the songs you played`);
}

// TalkBack (Play's pre-launch report tests it): two props that do nothing on Android by themselves.
for (const f of fs.readdirSync(path.join(app, "src"), { recursive: true }).map(String).filter((f) => f.endsWith(".tsx"))) {
  for (const tag of read(path.join("src", f)).split(/<(?=[A-Z])/)) {
    if (tag.includes("accessibilityElementsHidden") && !tag.includes("importantForAccessibility")) fail("TALKBACK", `${f}: accessibilityElementsHidden is for iOS only; add importantForAccessibility`);
    if (tag.includes('accessibilityRole="adjustable"') && !tag.includes("onAccessibilityAction")) fail("TALKBACK", `${f}: an adjustable control that can't be adjusted`);
  }
}

// 8. Deep links: the custom scheme opens only the app's own screens (no https links to verify).
if (/android:scheme="https"/.test((merged || "").replace(/<queries>[\s\S]*?<\/queries>/g, ""))) warn("DEEPLINK", "https deep links need assetlinks.json on the site");

// 9. Large screens: Android 16+ ignores the portrait lock on tablets and foldables.
if (config.orientation === "portrait") warn("ORIENTATION", "the app is locked to portrait; check it on a tablet or foldable, where Android 16+ ignores the lock");

// Manual: the 12 testers for 14 days, the IARC rating, the FGS declaration video, Data safety.
for (const [level, id, msg] of out) console.log(`${level} ${id}: ${msg}`);
console.log(`${out.filter((o) => o[0] === "FAIL").length} FAIL, ${out.filter((o) => o[0] === "WARN").length} WARN (${mergedPath ? "merged release manifest" : "source manifests"}, target SDK ${t || "?"}, permissions: ${[...perms].sort().join(", ")})`);
process.exit(out.some((o) => o[0] === "FAIL") ? 1 : 0);
