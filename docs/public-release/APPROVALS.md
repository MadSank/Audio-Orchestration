# What needs the owner's approval (2026-12-08)

Ticked items are settled. Each item says who does it: **you** (only the owner can) or **me** (once approved).

## Settled

- [x] **Website look:** back to Obi Night, like the phone (`3e4a195`).
- [x] **Commit email:** the commits that exist only on this PC now use the GitHub no-reply address. The 115 on GitHub keep Gmail. The backup is the branch `backup/before-email-swap`.
- [x] **Song names: neutral.** The eval set, the eval reports and the rated jumps stay on your PC, out of git (`.gitignore`). Eval rounds 2 and 4 read their picks from `eval/local_songs.json`, which also stays on your PC. Tests, comments and docs use invented names of the same shape. Older commits, here and on GitHub, still contain the real names, because only a history rewrite removes them.
- [x] **End on time leeway:** keeps the 6 % fallback.
- [x] **Battery: Spotify's way.** No exemption request. The helmet screen says how to set SAICS to Unrestricted and opens its battery settings (`4956ff4`). Gradle can't run here, so build it on your PC.
- [x] **Portrait:** stays locked on phones. Android 16+ ignores the lock on tablets and foldables, so check one on an emulator.

## Publishing (me, only on your go-ahead each time)

- [x] **Push `v6`** to GitHub: done 2026-12-08, up to `69692e9`.
- [x] **Publish the website:** done 2026-12-08. `main` moved forward to `v6` (`5a21c05`). The first build failed because the tests ran before the beat model was copied in, and that is fixed. The site is live.
- [ ] **Delete the backup branch** once the push looks right.

## Only you can do these

- [ ] **Play Store:** a Play Console account (USD 25, once), the package name, your upload key, the bundle build on your PC, the store forms, and a closed test with 12 testers for 14 days. Step by step in `PLAY_STORE.md`.
- [ ] **GitHub setting:** "Block command line pushes that expose my email" (Settings → Emails).
- [ ] **Custom domain** (optional): on `<you>.github.io` all your Pages projects share one origin, so another of them could read a visitor's Gemini key. A custom domain avoids that.
- [ ] **Google sign-in for Gemini** (optional): needs an OAuth client only you can create. Until then the button stays disabled; visitors use their own key.
- [ ] **Listen:** plan 2:00 of a song you know in the Length tab and press Save as WAV; are the seams fine?
- [ ] **Listen:** the three station mixes in `experiments/01-station-mix/out/`. If the seams are fine, it becomes a PC command (`saics mix`).
- [ ] **Clean-ups the sandbox couldn't do:** `Remove-Item -Recurse -Force C:\saics-jukebox`, then `git -C C:\saics worktree prune`, then `Remove-Item C:\tmpcd`.

## Still mine, no approval needed

- R18: find the engine test that fails now and then.
- Bring MORNING.md up to date with R9–R17 and the new commit ids.
