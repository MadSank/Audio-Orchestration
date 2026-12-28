import { EventSubscription, NativeModule, requireNativeModule } from "expo";

export type HelmetButton = "PLAY_PAUSE" | "NEXT" | "PREVIOUS";

export interface Track {
  uri: string;
  title: string;
  path: string;
  group: string;
  version: string;
  /** Gain to -14 LUFS from the track's analysis bundle (0 when missing). */
  gainDb: number;
  /** Bundle id ("" = not analysed). */
  trackId: string;
  /** Relative to the folder holding .saics (the key in override files). */
  file: string;
  groupName: string;
  bpm: number;
  camelot: string;
  notLoopable: boolean;
}

export interface SectionInfo {
  bars: number;
  /** "intro" | "verse" | "chorus" | "break" | "inst" | "outro" | "section" (no portal data). */
  kind: string;
}

/** The next cross-song move, as shown on Now Playing. */
export interface Timeline {
  id: string;
  bars: number[] | null;
  duration: number;
  /** False while still decoding: the last bar's end and the length are provisional. */
  complete: boolean;
}

export interface NextPortal {
  /** "portal": a matched jump; "back": back through the portal we came in on; "cut": fallback. */
  kind: "portal" | "back" | "cut";
  title: string;
  inBars: number;
  /** e.g. "chorus → chorus". */
  pair: string;
  bpm: number;
  camelot: string;
  landBar: number;
}

/** "Portals from" row: one target song. */
export interface PortalGroup {
  trackId: string;
  title: string;
  count: number;
  pair: string;
  bpm: number;
  camelot: string;
}

/** One slot of a Planned Jukebox: a pinned song or a bridge, and its hand-off into the next slot. */
export interface JukeboxRow {
  slot: number;
  trackId: string;
  uri: string | null;
  title: string;
  pinned: boolean;
  /** An "include" the planner placed inside its range. */
  included?: boolean;
  bpm: number;
  camelot: string;
  /** Into the next slot; null on the last planned slot. */
  handoff: "portal" | "cut" | null;
  score: number;
}

export interface JukeboxState {
  slot: number;
  /** Completions finished in the song playing. */
  done: number;
  /** Passes this song plays: the setting plus any added with Previous. */
  completions: number;
  /** Passes added to this song with Previous. */
  extra?: number;
  repeats: boolean;
  plan: JukeboxRow[] | null;
}

export interface JukeboxPin {
  uri: string;
  slot: number;
}

/** A song to play somewhere between two slots (the planner picks where). */
export interface JukeboxInclude {
  uri: string;
  from: number;
  to: number;
}

/** The softer asks beside the pins: includes, and rerolled songs kept out of a slot (slot -> track ids).
 * Another seed gives another good order; the same one gives the same plan. */
export interface JukeboxAsks {
  includes: JukeboxInclude[];
  avoid: Record<string, string[]>;
  seed: number;
}

export interface PlayerState {
  isPlaying: boolean;
  title: string | null;
  version: string | null;
  group: string | null;
  forever: boolean;
  vinyl: boolean;
  station: string;
  stationIndex: number;
  queueLength: number;
  position: number;
  duration: number;
  libraryCount: number;
  liked: boolean;
  /** Not again (experiment): this song is kept out of stations and the walk. */
  notAgain?: boolean;
  experiments?: boolean;
  /** Lyrics are looked up online for the songs played. */
  online?: boolean;
  /** Play next (experiment): the title of the song picked to come next. */
  upNext?: string | null;
  /** How many picks wait after it. */
  upNextMore?: number;
  /** Tempo arc, while it plays: the tempo it aims at now. */
  arc?: { bpm: number; minutes: number; played: number } | null;
  /** More like this (experiment): the title of the song it started from. */
  like?: string | null;
  /** End on time (experiment): when the song reaches its real ending (epoch ms), or null. */
  endsAt?: number | null;
  versionIndex: number;
  versionCount: number;
  versions: { uri: string; title: string; version: string }[];
  trackId?: string;
  bpm?: number;
  camelot?: string;
  bar?: number;
  sections?: SectionInfo[];
  sectionKind?: string;
  /** Songs waiting to be analysed on the phone, and the one in progress. */
  analysing?: number;
  analysingTitle?: string | null;
  /** The phone's analysis, by file name: who's waiting, who's being read and how far, who can't be. */
  analysis?: Analysis;
  /** The playing song's file, relative to its folder. */
  path?: string | null;
  /** Loop points in the playing song's analysis; null when it hasn't been analysed. */
  jumpPoints?: number | null;
  /** Forever jumps taken in this song. */
  jumps?: number;
  nextPortal?: NextPortal | null;
  /** The Planned Jukebox while its station plays. */
  jukebox?: JukeboxState | null;
  /** The saved plan: slot (as a string) -> song uri. */
  jukeboxPins?: Record<string, string>;
  jukeboxCompletions?: number;
  jukeboxIncludes?: JukeboxInclude[];
  /** The latest error the player spoke (also shown on screen); at = epoch ms. */
  error?: { text: string; at: number } | null;
  jukeboxAvoid?: Record<string, string[]>;
  jukeboxSeed?: number;
  /** "Learn the buttons" is on: the presses heard so far, as "NEXT 2". */
  tour?: string[] | null;
  /** Shuffle on: the two-stage shuffle and the portal walk; off: library order, each song whole. */
  shuffle?: boolean;
  /** Speed and sound, made from the song itself: its place in Speed.ALL (Speed.kt), 0 is Normal. */
  speed?: { index?: number; name: string; rate: number };
  /** The versions the phone makes from any song, as rings for the Versions record. */
  sounds?: { uri: string; title: string; version: string }[];
  /** The last Artist vs Artist pair picked (null: none yet). */
  versus?: { a: string; b: string } | null;
}

export interface Analysis {
  queue: string[];
  current: string | null;
  /** How far the current song has got, 0 to 1. */
  progress: number;
  unreadable: Record<string, string>;
}

/** Where a song's analysis stands, in words: Crate and Now Playing say the same thing. */
export function readingNote(path: string | null | undefined, a: Analysis | undefined): string {
  const name = (path ?? "").split("/").pop() ?? "";
  if (a && name) {
    if (a.current === name) return `Reading now · ${Math.round(a.progress * 100)}%`;
    const i = a.queue.indexOf(name);
    if (i >= 0) return `Waiting to be read · ${i + 1} in line`;
    if (a.unreadable[name]) return "Can't be read on the phone";
  }
  return "Not read yet";
}

export interface ButtonEvent {
  type: "press" | "action";
  button: HelmetButton;
  count: number;
  keyCode?: number;
  keyName?: string;
  sinceLastMs?: number | null;
  at: number;
}

/** Just played (experiment): a song heard, and when (epoch ms). */
export type JustPlayedRow = { uri: string; title: string; version: string; at: number };
/** Last ride: a song, a jump inside it (from and to in seconds) or a mix into it, and when (epoch ms). */
export type RideRow = {
  at: number; kind: "song" | "jump" | "mix"; uri: string; title: string; version: string;
  from: number; to: number; /** A jump the listener stopped. */ stopped: boolean;
};
/** Most played (experiment): a song and how often it was played. */
export type MostPlayedRow = { uri: string; title: string; version: string; plays: number };

export interface PlayerSettings {
  tts: boolean;
  earcons: boolean;
  announceTitles: boolean;
  /** Round 4 experiments (Not again, Tempo arc). */
  experiments: boolean;
  /** Look up lyrics for the songs played: off until switched on. */
  online: boolean;
  multiWindowMs: number;
  tripleWindowMs: number;
}

type Events = {
  onButton(e: ButtonEvent): void;
  onState(s: PlayerState): void;
  /** Button actions and engine events: "jump-soon" | "jump" | "portal" | "version" | "track" | "repeat" | "error" | ... */
  onAction(a: { action: string; detail?: string; version?: string }): void;
};

declare class SaicsPlayerModule extends NativeModule<Events> {
  pickFolder(): Promise<string | null>;
  getFolder(): string | null;
  scanLibrary(): Promise<Track[]>;
  /** Songs came or went since the last scan (names only: quick). Rejects when the folder can't be read. */
  folderChanged(): Promise<boolean>;
  refreshAnalysis(): Promise<void>;
  /** What the laptop set aside, from .saics/set_aside_manifest.json (empty if it isn't on the phone). */
  getSetAside(): Promise<{ source: string; dest: string }[]>;
  /** The last scan's result, without walking the folder again. */
  getLibrary(): Promise<Track[]>;
  canWriteOverrides(): boolean;
  /** Group review; each resolves false when the override file can't be written. */
  setNotLoopable(uri: string, notLoopable: boolean): Promise<boolean>;
  mergeGroups(from: string, into: string): Promise<boolean>;
  splitTrack(uri: string): Promise<boolean>;
  toggleLike(uri: string): Promise<void>;
  /** Not again (experiment): keep this song (every version) out of stations and the walk, and move on; again: bring it back. */
  toggleNotAgain(uri: string): Promise<void>;
  /** End on time (experiment): 5, 10, 20, 30 minutes, then off. */
  cycleEndOnTime(): Promise<void>;
  /** Play next (experiment): this song comes right after the one playing; false when it can't (Jukebox, Artist vs Artist). */
  playNext(uri: string): Promise<boolean>;
  /** Tempo arc (experiment): calm, a peak, calm again over `minutes`; false without analysed tempos. */
  startArc(minutes: number): Promise<boolean>;
  /** More like this (experiment): from the song playing; false without an analysed one. */
  startLike(): Promise<boolean>;
  /** Just played (experiment): the last songs heard, newest first. */
  getJustPlayed(): Promise<JustPlayedRow[]>;
  /** Last ride: what was heard since the last half-hour break, oldest first. */
  getRide(): Promise<RideRow[]>;
  /** Every jump stopped on this phone, as rows of that list. */
  getStopped(): Promise<RideRow[]>;
  /** Empties that list; stopped jumps stay stopped. */
  clearRide(): Promise<void>;
  /** Never take this jump again on this phone, or allow it again. */
  stopJump(uri: string, from: number, to: number, stop: boolean): Promise<void>;
  /** Most played (experiment): the 15 songs played most, with the count. */
  getMostPlayed(): Promise<MostPlayedRow[]>;
  /** Not again's list (experiment): the hidden songs, one row each. */
  getHidden(): Promise<{ uri: string; title: string; version: string }[]>;
  /** Switch to this version of the playing song: a file on the next bar, a sound (state.sounds) at once. */
  pickVersion(uri: string): Promise<void>;
  /** Skip the portal shown on Now Playing and keep the current song. */
  stayPortal(): Promise<void>;
  /** The playing song's downbeats in seconds (null: not analysed) and its length, for the record. */
  getTimeline(): Promise<Timeline | null>;
  /** The song's synced lyrics (.lrc text from .saics/lyrics/, else looked up online) in one form (default the original:
   *  "roman" is it in Latin letters, "en" in English), or null when it has none. */
  getLyrics(trackId: string, kind?: "orig" | "roman" | "en"): Promise<string | null>;
  /** Whether this song's lyrics haven't been looked up online yet. */
  lyricsWanted(trackId: string): Promise<boolean>;
  /** Keep what the look-up found, in the app's own storage (null: it surely found nothing). */
  saveOnlineLyrics(trackId: string, text: string | null): Promise<void>;
  /** Play on from this many seconds into the song playing, on the nearest downbeat. */
  seek(seconds: number): Promise<void>;
  /** A hand on the record: the sound fades out and nothing new is decided until it lets go. */
  hold(on: boolean): Promise<void>;
  getPortalsFrom(trackId: string): Promise<PortalGroup[]>;
  startStation(index: number): Promise<void>;
  /** Artist vs Artist: two artists, their songs (uris) taking turns. */
  startVersus(a: string, b: string, sideA: string[], sideB: string[]): Promise<void>;
  toggleShuffle(): Promise<void>;
  /** The next speed or sound: Normal → Slowed → … → Old radio → Normal. */
  cycleSpeed(): Promise<void>;
  /** "Report a problem": what the player did lately, as text the owner may choose to share. */
  diagnostics(): Promise<string>;
  /** The plan these pins give, one row per slot (rejects with a reason for pins that can't be planned). */
  planJukebox(pins: JukeboxPin[], completions: number, asks: JukeboxAsks): Promise<JukeboxRow[]>;
  /** Start the Jukebox (no pins: Blind); while it plays, re-plan after the song playing. */
  startJukebox(pins: JukeboxPin[], completions: number, asks: JukeboxAsks): Promise<void>;
  playTrack(uri: string): Promise<void>;
  togglePlay(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  toggleForever(): Promise<void>;
  toggleVinyl(): Promise<void>;
  getState(): Promise<PlayerState>;
  simulatePress(button: HelmetButton): Promise<void>;
  /** While on, a press says what it does instead of doing it; ends by itself after 30 quiet seconds. */
  setButtonTour(on: boolean): Promise<void>;
  getButtonLog(): Promise<ButtonEvent[]>;
  getSettings(): Promise<PlayerSettings>;
  setSettings(values: Partial<PlayerSettings>): Promise<PlayerSettings>;
  speak(text: string): Promise<void>;
  isIgnoringBatteryOptimizations(): boolean;
  /** SAICS's page in Android's settings, where Battery → Unrestricted keeps playback alive with the screen off. */
  openBatterySettings(): void;
}

const SaicsPlayer = requireNativeModule<SaicsPlayerModule>("SaicsPlayer");
export default SaicsPlayer;

export const STATIONS = ["Infinite Ride", "Vinyl Ride", "Late Night", "Liked", "Jukebox"] as const;
export const JUKEBOX = 4;

export function addListener<K extends keyof Events>(name: K, fn: Events[K]): EventSubscription {
  return SaicsPlayer.addListener(name, fn);
}
