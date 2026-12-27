# Third-party components

SAICS itself is all rights reserved (see `LICENSE`). It is built on these components, each under its own licence. The full licence texts are shipped with each package (`node_modules/<name>/LICENSE`, Python site-packages, Gradle artifacts).

## Website and PC app (`desktop/`)

| Component | Licence |
|---|---|
| react, react-dom | MIT |
| three | MIT |
| @react-three/fiber | MIT |
| Vite, vitest (build and test only) | MIT |

## Android app (`app/`)

| Component | Licence |
|---|---|
| Expo, expo-router, expo-constants, expo-font, expo-linking, expo-status-bar | MIT |
| react, react-native | MIT |
| react-native-safe-area-context, react-native-screens, react-native-svg | MIT |
| AndroidX Media3 (exoplayer, session, common) | Apache-2.0 |
| ONNX Runtime | MIT |

## Analysis engine (`engine/`)

| Component | Licence |
|---|---|
| numpy, scipy | BSD-3-Clause |
| librosa | ISC |
| soundfile | BSD-3-Clause |
| pydub | MIT |
| pydantic | MIT |
| pyloudnorm | MIT |
| PyTorch, torchaudio (optional analysis extra) | BSD-3-Clause |
| Beat This! (beat-this) and its `small0` / `final0` checkpoints (`beat_small.onnx`) | MIT |
| Demucs (optional analysis extra; also the teacher of SAICS's own `singing.onnx`) | MIT |

## Fonts

| Font | Licence |
|---|---|
| Archivo, Archivo Narrow | SIL Open Font License 1.1 |
| IBM Plex Mono | SIL Open Font License 1.1 |
| Shippori Mincho | SIL Open Font License 1.1 |

## Online services (data, not code)

The app and the website send a song's title and artist only to lrclib.net (lyrics). The PC engine's optional `saics covers` also asks the iTunes Search API and the Deezer API (cover art). Covers and lyrics are fetched for the user's own listening and are not redistributed. Gemini is used only with a user's own key or Google account.
