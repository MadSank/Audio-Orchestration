# Every feature: what it needs today, and the path for any user

R0 survey, 2026-12-07. "Today" means the owner's setup. The public path never needs a PC, an install, an account or a key, except where a feature is locked behind the user's own Gemini.

| Feature | Needs today | Public path | Ledger |
|---|---|---|---|
| Pick and play your music | PC: the dev server's `/__music` reads a folder set in `.env`. Web: FolderSource (folder picker) | Web: folder picker, with a file-input fallback. Phone: `READ_MEDIA_AUDIO` or the folder picker. Remove the dev source from production builds | R3, R5 |
| Library and song groups (versions of one song) | `saics analyze` on the PC (groups.py, fpcalc) writes `library.json` | Group on the device from tags and file names, with no fingerprints. Duplicates are found by size plus a short audio hash | R3 |
| Set-aside triage (sound effects out of the music) | PC `saics triage --apply` moves files | Flag only: a hidden list on the device. Never moves or deletes files | R3, R5 |
| Beats, downbeats, bars, sections, key, loudness | PC: Beat This `final0` + Demucs. **Phone: `Lite.kt` already does it on the device** (Beat This `small0` ONNX, golden-tested against `engine/saics/lite.py`) | Phone: Lite as is. Web: a TS port of `lite.py` using onnxruntime-web (MIT) and the same `beat_small.onnx`, in a Web Worker, cached in IndexedDB | R1 |
| Forever jumps (infinite single-song loop) | PC jumps.py. Phone: Lite's jump finder | Web: port of Lite's jump finder. Measure it against the PC bundles | R2 |
| Portals (song-to-song transitions) and Infinite Ride | PC portals.py writes `portals.json` | A TS port of the portal finder over the device's bundles, done incrementally as songs are analysed | R2 |
| Planned Jukebox (pinned songs + bridges) | `jukebox.json` from the PC. The desktop already has `planWorker.ts` | Build the index on the device from the portals | R2 |
| Versions (vinyl, slowed, nightcore…) | Already on the device: Kotlin chains, and Web Audio on the PC app | No change | — |
| Covers | PC covers.py (iTunes, Deezer) writes `covers/` | Fetch on the device. Only title and artist leave it. Cache locally | R3, R5 |
| Synced lyrics | PC lyrics.py (lrclib) | Fetch on the device. Only title and artist leave it | R3, R5 |
| Romanised lyrics | PC lyrics_extras: Gemini through the owner's `agy`, with a rule-based fallback | Rule-based romanisation on the device, open to everyone. Gemini romanisation is locked behind the user's own key | R4 |
| English lyrics | PC lyrics_extras: Gemini through `agy` | **Locked**: the user's own Gemini key or Google sign-in | R4 |
| Gemini jump judge and jump flags | PC gemini_judge, gemini_jumps | **Locked**, and optional: with the user's own key, it judges their jumps on the device | R4 |
| Taste model, rating sessions, evaluation, render | PC only, used for tuning the algorithm | Owner-only tools. They are not shipped and stay in the repo | — |
| Phone sync (adb push of bundles) | PC + adb | Not needed: the phone analyses songs itself | — |
| Helmet buttons, ride mode, background playback | Already on the device (Media3) | No change. Check against Play foreground-service rules | R5 |
| The room (3D turntable, shelf, cubby wall, plays) | Browser only | No change. The 3D deck falls back to flat without WebGL | — |

## Play Store notes (from mjmirza/app-store-compliance, read 2026-12-07)

The repo's own licence is OpenRoots ORA 2.3: free for individuals. We run its checks; we copy none of its text or code into SAICS. Its dates are its own claims, so they will be checked on Google's pages at R5.

- `targetSdkVersion` must be at least 36 now, and plan for 37. Test background audio on API 37 (Android 17 "background audio hardened").
- Every foreground service declares `foregroundServiceType` with its permission, and is declared in Play Console with a demo video. The owner records the video.
- Request only the permissions the app needs, with an explanation screen first. The app must keep working when the user declines. No `MANAGE_EXTERNAL_STORAGE`.
- The Data safety form must match what the app actually does at runtime. Off the device go: title and artist to lrclib, iTunes and Deezer; lyrics to Gemini only with the user's own key. Before anything goes to Gemini, show a consent screen naming the provider and the data.
- A privacy policy, reachable inside the app.
- No accounts. Google sign-in only calls Gemini and creates no SAICS account, so no deletion flow is needed. Add "forget my key / sign out", which deletes it from the device.
- The user's key goes in EncryptedSharedPreferences or the Keystore, excluded from backups. No cleartext traffic.
- An IARC content rating, done by the owner in Play Console.
- Listing: honest name, text and screenshots. Phone 9:16 screenshots, and foldable screenshots from April 2027. Remove orientation locks and support resize.
- The owner registers the package name for developer verification, and a new personal account needs 12 testers for 14 days in a closed test before production.
- Pre-submit check: `bash <repo>/agent-os/hooks/app-store-compliance-guard.sh <app folder>` in Git Bash. Its result is only a check, not approval.
