# Privacy scrub (R0b, 2026-12-07)

## Fixed in the working tree

- **Home paths and the Windows user name.** There were 12 tracked files: AUDIT.md, PLAN.md, 6 plan and spec docs, eval/README.md, 2 engine tests and 2 adb helper scripts.
  - In docs, the paths became `<MusicFolder>` and `%USERPROFILE%`.
  - The tests now read the library from the `SAICS_MUSIC` environment variable and skip without it. With it set, all 102 pass.
  - The adb scripts find adb on PATH or under `%LOCALAPPDATA%`.
- **Commit email.** This repo now commits as `235921841+MadSank@users.noreply.github.com` (repo-local `git config user.email`). To undo: `git config --unset user.email`.
- **Licence.** `LICENSE` (root and `app/`) is now all rights reserved, which replaces Expo's stray MIT template. Third-party credits are in `THIRD_PARTY_NOTICES.md`.

No name, email, phone number, key, keystore, `.env` or credential file is tracked.

## For the owner to decide (not changed)

1. **Your Gmail address is the author of every earlier commit.** That is 174 commits on all branches: 115 already on GitHub `main`, 99 on GitHub `v6`, and 69 more that are local only, on `v6`. Anyone who opens the repo's history can see it.
   - The local-only commits can still be re-authored before you push, with no effect on GitHub:
     ```powershell
     git -C C:\saics rebase origin/v6 --exec "git commit --amend --no-edit --reset-author"
     ```
     `--reset-author` uses the no-reply email now set for this repo. It also rewrites those commits' dates to now.
   - The commits already on GitHub need a history rewrite and a force-push, for example with `git filter-repo --mailmap`. That changes every commit id and is your call. GitHub's setting "Block command line pushes that expose my email" stops it happening again.
2. **Old history still holds the home paths.** 15 earlier commits contain `C:\Users\ASUS...`. They go away only with the same kind of history rewrite.
3. **Song names from your library** appear as test data and in eval reports: engine/tests/*, `engine/tests/data/jump_regressions_rated5.json`, eval/*.md, `eval/set.txt` and some plan docs. They show what is in your library, though not who you are. To make them private, the tests need neutral ids and the reports have to move out of git, which loses the evaluation trail that hard rule 6 relies on. My recommendation: keep them, because they're about the songs, not about you. If you'd rather hide them, say so.

## What the public builds send

The website and the app send only a song's **title and artist** to lrclib, for lyrics. Covers come from inside the music files. They send lyrics to Gemini only when the user adds **their own** key, and only after a consent screen. There are no analytics and no crash reporting. R3 and R5 check each build for this.
