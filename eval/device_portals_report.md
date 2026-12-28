# Portals made on the phone or in the browser (2026-12-28)

For a folder the PC hasn't analysed. Until now these portals had no way to know where somebody sings,
so most of them left or landed in the middle of a line. `singing.onnx` (546 KB, engine/saics/singing.py)
hears it from the picture the beat model already uses.

507 songs of the owner's library, judged by what the PC knows about them. Each song's singing was
judged by a network that had never heard it, nor another version of it (five folds by song group).

| Rules | Portals | Songs with a way out | Leave mid-line | Land mid-line | Level step over 6 dB |
|---|---|---|---|---|---|
| PC | 2382 | 275 | 0% | 0% | 0% |
| Phone and browser before | 5256 | 387 | 71% | 68% | 11% |
| Singing, limit 0.3 | 1816 | 224 | 13% | 12% | 8% |
| **Singing, limit 0.1 (used)** | **1236** | **173** | **8%** | **8%** | **7%** |
| Singing, limit 0.05 | 933 | 143 | 5% | 7% | 8% |

The detector itself: area under the curve 0.948 over all beats, 0.965 within a typical song.

What this doesn't show:
- It was measured with the PC's beats, not the phone's own.
- "Sung" is Demucs' opinion (the PC's), not a person's.
- The owner rated 14 of them blind on 28 December (round 12): mean 4.57 of 5, thirteen rated 4 or 5; five of the PC's got 4.40. The limit of 0.1 is a choice: fewer portals, cleaner ones.
- Fewer songs have a way out than before (173 against 387); the rest are left by a cut on the phrase.
- The network learned from the owner's own library. Other kinds of music may score lower.
