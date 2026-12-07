# On-device analysis against the PC (R2, 2026-12-07)

20 songs, evenly spread through the library (ids only). The browser runs `desktop/src/analysis`, the same model and steps as the phone's Lite analysis. The PC bundles come from Beat This `final0` + Demucs. Rerun: `tools/compare-web.test.ts`.

| | Mean |
|---|---|
| Beat F-measure (±70 ms) | 0.958 |
| Bar (downbeat) F-measure | 0.857 |
| Tempo error | 2.61 % |
| Same key / compatible key (Camelot) | 12 / 16 of 20 |
| Loudness difference | 0.14 LU |
| Forever jumps, PC / web (web jumps matching a PC jump) | 129 / 114 (48) |
| Song pairs joined by portals, PC / web / both | 2 / 7 / 1 (web edges: 17) |
| Analysis time in Node (one core) | 7.1 s per song of 236 s on average |

| Song | Beat F | Bar F | BPM PC / web | Key PC / web | ΔLUFS | Jumps PC / web (match) | Time s |
|---|---|---|---|---|---|---|---|
| 14d4f318 | 0.839 | 0.259 | 157.89 / 157.89 | 11B / 11B | 0.15 | 1 / 5 (0) | 12.9 |
| 339f8d67 | 0.963 | 0.875 | 142.86 / 142.86 | 6B / 6B | 0.16 | 8 / 8 (7) | 5.4 |
| 04157aee | 0.901 | 0.734 | 150 / 76.92 | 7A / 7A | 0.13 | 6 / 0 (0) | 12.8 |
| dcd4c4bf | 0.997 | 0.992 | 125 / 125 | 5B / 6A | 0.10 | 13 / 13 (6) | 7.7 |
| 94becfd4 | 0.940 | 0.948 | 130.43 / 130.43 | 12B / 12A | 0.15 | 12 / 10 (4) | 7.4 |
| 64678c77 | 0.903 | 0.723 | 142.86 / 142.86 | 7B / 7B | 0.19 | 6 / 11 (3) | 8.2 |
| 85a7ad85 | 0.999 | 0.988 | 157.89 / 157.89 | 7B / 7B | 0.14 | 13 / 13 (2) | 7.6 |
| db7064cf | 0.985 | 0.846 | 130.43 / 130.43 | 4B / 7B | 0.13 | 0 / 2 (0) | 3.3 |
| 8a4e8861 | 0.995 | 0.995 | 100 / 100 | 6A / 6A | 0.21 | 11 / 8 (7) | 8.3 |
| dc5d61ef | 0.995 | 0.982 | 96.77 / 96.77 | 8A / 8A | 0.12 | 6 / 5 (2) | 5.9 |
| 5859f50a | 0.959 | 0.947 | 130.43 / 130.43 | 7A / 7B | 0.12 | 4 / 2 (2) | 7.5 |
| b51b62df | 0.998 | 0.986 | 130.43 / 130.43 | 11A / 11B | 0.14 | 4 / 6 (0) | 4.1 |
| 037ac9bb | 0.996 | 0.996 | 120 / 120 | 3B / 3B | 0.12 | 13 / 13 (11) | 8.2 |
| f032bc49 | 0.990 | 0.830 | 125 / 125 | 7B / 7B | 0.13 | 0 / 0 (0) | 5.0 |
| 04b18910 | 0.997 | 1.000 | 120 / 120 | 4B / 4B | 0.17 | 14 / 14 (4) | 9.1 |
| a4e43b01 | 0.993 | 0.898 | 115.38 / 115.38 | 1A / 1B | 0.17 | 4 / 0 (0) | 6.6 |
| 6fae0369 | 0.996 | 0.882 | 130.43 / 130.43 | 3B / 3B | 0.11 | 2 / 0 (0) | 4.9 |
| 32de03af | 0.922 | 0.749 | 107.14 / 103.45 | 6A / 7B | 0.11 | 2 / 0 (0) | 6.0 |
| d9f1bab1 | 0.886 | 0.688 | 142.86 / 142.86 | 11B / 7B | 0.12 | 4 / 0 (0) | 6.7 |
| a67480ea | 0.915 | 0.822 | 150 / 150 | 10A / 10A | 0.14 | 6 / 4 (0) | 5.0 |
