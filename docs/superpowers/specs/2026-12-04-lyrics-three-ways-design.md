# Lyrics three ways: original, romanised, English — design

Status: draft for the owner's approval, 2026-12-04. Builds on `2026-12-04-synced-lyrics-design.md`.

## Intent

The owner listens to many Hindi, Japanese and Telugu songs and wants to follow them on Now Playing in three forms:

1. **Original**, in the song's own script (दिल से कहो · 月を追いかける · గాలివాలుగా);
2. **Romanised**, the same words in English letters, as sung ("Dil se kaho" · "Tsuki wo oikakeru" · "Yacchatte ii n desu ka?");
3. **English**, what the line means.

Tapping the Lyrics word on Now Playing cycles **Original → Romanised → English → Off**. Songs in English keep today's two states (On → Off).

## Goals

- More of these songs get synced lyrics at all. lrclib has most of them in their own script; today's file-name queries miss names like `KAZENE月を追いかけるジャズアレンジcover`.
- Each song in these languages gets a romanised and an English version, timed line for line with the original, made once on the PC and saved next to the original, so the phone stays offline.
- Same toggle on the phone and the PC app.

## Non-goals

- Other languages (Korean, French, Spanish …). The language test is written so adding one later is a table entry, not a redesign.
- Lyrics for songs lrclib doesn't have (no transcription from audio).
- Loosening the matching rules: duration tolerance, mashup skip and the cover/remix rules stay as they are.
- Editing translations in the app.

## Anti-goals (failure even if it works)

- Lyrics of any kind in Ride mode.
- Lyrics or translations committed, published, or sent anywhere except lrclib (titles only, as today) and Gemini (the lyric text, owner-approved, never file names or audio).
- Re-asking Gemini for songs already done: a re-run of `saics lyrics` must cost nothing for unchanged songs.
- A wrong romanised/English line shown against the wrong time: all three files share the original's timestamps exactly.
- Paying for anything.

## Constraints

- Licences MIT/BSD/Apache/LGPL only. Fallback libraries are checked when added; anything else is asked first.
- The MADLAD-400 model (Apache-2.0, ~6 GB) is downloaded only after the owner says yes, at that moment.
- Analysis writes only inside `.saics/`. Audio files are never touched.
- Gemini is reached only through the owner's signed-in `agy` CLI (`gemini_judge.ask`), free.

## Approaches (decided)

| | How | Trade-off |
|---|---|---|
| **A. Gemini writes romanised + English (chosen)** | Each song's timed lines go to Gemini once; it returns both forms for every line. | Best quality: handles kanji readings particular to the song, and Hindi that lrclib only has in Latin letters. Needs agy to be up. |
| B. Rule-based romanisation, Gemini for English only | `indic-transliteration` for Hindi/Telugu, a Japanese reading dictionary for kana/kanji. | Offline and fast; exact for Hindi/Telugu, rough for Japanese lyrics. |
| C. Offline translation model for English | MADLAD-400 on the RTX 4070. | No network; weaker on poetic lines; 6 GB. |

The owner chose **A, with B (and C for English) as the backup** when Gemini fails or is unavailable.

## Design

### 1. Which songs

A song is in scope when its lyrics are Hindi, Japanese or Telugu:

- **Script test:** the lyric text contains Devanagari (U+0900–097F) → `hi`; Telugu (U+0C00–0C7F) → `te`; kana or kanji (U+3040–30FF, U+4E00–9FFF) → `ja`. Majority script wins.
- **Hindi in Latin letters:** lrclib often has Hindi written in English letters. These are caught by a small list of very common Hindi words (hai, main, tum, nahi, dil, mera, tera, kya, ho, se, ke, ki …): if at least 25% of the words are on the list, it's `hi` in Latin letters. (Builder's call: the exact list and threshold, tuned on the library's actual lyrics.)

### 2. Fetching more of them (search only)

`query_for` gains:
- titles in 「」 or 『』 are taken as the title (`KAZENE「藍色」` → `藍色`, artist KAZENE);
- download-site prefixes and video junk are stripped (`y2mate.com -`, `x2mate.com -`, `Y2meta.app -`, `yt5s.io -`, `(320 kbps)`, `Official Music Video`, `MV`, `Lyric Video`, `[videoid]`);
- a native-script name with no separator is searched as-is.

When several records match equally, **prefer the one in the song's own script** (Devanagari over Latin-letter Hindi).

### 3. The three files

In `.saics/lyrics/`:

- `<id>.lrc`: the original, as today.
- `<id>.roman.lrc`: romanised.
- `<id>.en.lrc`: English.

All three have exactly the same timestamps, line for line. Blank or instrumental lines stay blank in all three.

When lrclib only had Hindi in Latin letters, that text becomes `<id>.roman.lrc`, and Gemini writes the Devanagari for `<id>.lrc`. The rule-based backup can't do this, so without Gemini the song keeps its Latin text as the original and has no separate romanised file.

The index entry gains `lang` (`hi|ja|te`), `extras` (`["roman","en"]`, whichever exist), `extras_source` (`gemini|rules|madlad` per file), and `extras_of`, a hash of the original's text. When the original changes, the extras are remade.

### 4. Making the extras

`saics lyrics` gains a step after fetch and retime:

- **Gemini:** one prompt per song with numbered lines. It asks for JSON `[{i, roman, en}]` (plus `orig` when the source was Latin-letter Hindi). The reply is checked: the same count and the same indices, with no line empty where the original isn't. A bad reply is retried once, then the song falls back. Songs are done one at a time, with a log line each.
- **Fallback, romanised:** `indic-transliteration` for `hi`/`te` (exact). For `ja`, a reading dictionary (`cutlet` with `fugashi` + `unidic-lite`; licences checked when added).
- **Fallback, English:** MADLAD-400, used only if the owner has allowed the download. Otherwise the song simply has no `en` file until a later run reaches Gemini.
- Skip a song when its extras exist and `extras_of` matches. `--force-extras` remakes them.

Retimed versions (§ retime in the synced-lyrics design) get their extras the same way: the version's time map is applied to all three files.

`saics sync-phone` already copies everything in `lyrics/`, so it needs no change.

### 5. Phone and PC app

- **Native:** `getLyrics(trackId, kind)`, where `kind` is `"orig" | "roman" | "en"`. It looks for `<id>.lrc`, `<id>.roman.lrc` and `<id>.en.lrc` through the same SAF lookup, and returns null when a file is missing. `LyricsFiles.fileName` takes the kind.
- **The toggle:** the Lyrics word on Now Playing cycles Original → Romanised → English → Off. Its label shows the mode (`Lyrics`, `Romaji`/`Sung`, `English` — builder's call on the exact words, checked on the phone against the design). For a song without one of the extras, that mode is skipped. Kept in memory on the phone and in localStorage on the PC, like today.
- **Display:** unchanged. The current line is large, with the next line dim beneath, in the chosen form.
- **Ride mode:** untouched, no lyrics.

## Testing

- Engine, with Gemini injected as a function:
  - the script and Latin-Hindi tests;
  - query cleaning on real file names from the library;
  - own-script preference;
  - the reply check (wrong count, missing index, empty line, broken JSON → retry → fallback);
  - skipping by `extras_of`;
  - same timestamps across the three files;
  - retimed extras.
- Phone: `LyricsFiles` unit tests per kind; the toggle checked on the phone with a Japanese and a Hindi song.
- Coverage report: how many hi/ja/te songs before and after, and how many have each extra.

## Calls made in writing this up (owner to check)

- **Ties across scripts:** today, two matching uploads whose texts differ count as "doubtful", so no lyrics. A Devanagari upload and a Latin-letter upload of the same song always differ. So the own-script preference runs **before** the doubt check: among records that pass matching, keep the ones in the song's own script (when there are any), then apply today's tie rule to those.
- **Romanised style:** casual, the way fans write it. Hepburn for Japanese without macrons ("Tsuki wo oikakeru", particles as sung: wa, o, e). For Hindi and Telugu, no diacritics ("Neeli merupu", not "Gālivālugā"); the rule-based backup's output is simplified to match.
- **English lines inside these songs** (common in J-pop) stay as they are in all three files.
- **Running out of free Gemini quota mid-run:** the run stops asking Gemini, uses the backup for the remaining songs, and marks them `rules`. A later run upgrades them to Gemini.

## Left to the builder

- The Hindi word list and its threshold.
- The exact toggle labels.
- The Gemini prompt wording.
- Batching, if one-song-per-call proves too slow.
