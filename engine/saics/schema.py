"""Analysis bundle contract, schema `saics.analysis/6` (see PLAN.md).

Any change to these models bumps SCHEMA and the app-side type in the same change
(CLAUDE.md hard rule 8).
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

SCHEMA = "saics.analysis/9"  # /7: + breaks; /8: structural jumps; /9: Forever endings
LIBRARY_SCHEMA = "saics.library/7"
PORTALS_SCHEMA = "saics.portals/2"  # P4a: `.saics/portals.json` (saics.portals)
JUKEBOX_SCHEMA = "saics.jukebox/1"  # `.saics/jukebox.json`: per-song facts for the Jukebox


class _M(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class Track(_M):
    id: str
    file: str  # relative to the music folder, forward slashes
    title: str = ""
    artist: str = ""
    duration_s: float
    codec: str
    native_sample_rate: int
    decoder_offset_ms: float = 0.0  # ffmpeg's stream start time (encoder delay/priming); R1


class Triage(_M):
    cls: Literal["music", "sfx", "speech", "short", "unreadable", "duplicate", "not_audio"] = Field(
        "music", alias="class"
    )
    reasons: list[str] = []


class Group(_M):
    id: str
    version: str = "original"
    evidence: str = ""


class Loudness(_M):
    integrated_lufs: float
    gain_db: float  # gain to reach -14 LUFS


class Tempo(_M):
    bpm: float
    stable: bool
    confidence: float


class Meter(_M):
    beats_per_bar: int
    confidence: float


class Key(_M):
    tonic: str
    mode: Literal["major", "minor"]
    camelot: str
    confidence: float


class Section(_M):
    start_bar: int
    end_bar: int  # exclusive
    label: str | None = None
    group: int  # repeat class: sections with the same group are repeats of each other


class Break(_M):
    """A silence or near-silent breakdown: a first-class jump/transition point."""

    start_beat: int  # beat nearest the start of the drop
    end_beat: int  # beat nearest the point where the music returns
    start_s: float
    end_s: float
    depth_db: float  # lowest short-term level relative to the track's typical level (negative)
    kind: Literal["silence", "breakdown"]  # silence: <= -30 dB; breakdown: <= -15 dB
    ramp_up: bool  # the music comes back: the 4 s after the break average >= -8 dB
    return_db: float  # level of those 4 s relative to the track's typical level


class Jump(_M):
    """Instead of playing bar `from_bar`, continue at bar `to_bar` (both start on downbeats)."""

    from_beat: int
    to_beat: int
    from_bar: int
    to_bar: int
    score: float
    kind: Literal["repeat", "break"]
    xfade_ms: float
    label: str  # e.g. "B2:5 → B1:5" (repeat group letter, instance, bar in section)
    context: float  # mean bar similarity over the 4 bars before and after the seam
    lyric: float  # vocal-stem chroma continuity across the seam (1 = instrumental both sides)
    distance_s: float


class Cue(_M):
    beat: int
    score: float
    reason: str


class Cues(_M):
    out: list[Cue] = []
    in_: list[Cue] = Field([], alias="in")


class TrackBundle(_M):
    schema_: Literal["saics.analysis/9"] = Field(SCHEMA, alias="schema")
    track: Track
    triage: Triage = Triage()
    group: Group
    loudness: Loudness
    tempo: Tempo
    meter: Meter
    key: Key
    beats: list[float]  # seconds
    downbeats: list[int]  # indices into beats
    sections: list[Section]
    bar_energy: list[float]  # per bar, 0..1
    vocal_activity: list[float]  # per beat, 0..1
    breaks: list[Break] = []  # silences / near-silent breakdowns (since /7)
    jumps: list[Jump] = []  # P3 structural jumps (since /8; aligned, no end jumps since /9)
    outro_bar: int = 0  # bar where the ending starts (since /9; == bar count if no outro)
    loopable: bool = True  # False: Forever never loops this song (owner override, /9)
    cues: Cues = Cues()  # P4

    def dump(self) -> str:
        return self.model_dump_json(by_alias=True, indent=None)


class LibraryTrack(_M):
    id: str
    file: str
    size: int
    mtime_ns: int
    group: str
    version: str
    cls: str = Field(alias="class")


class LibraryGroup(_M):
    name: str
    tracks: list[dict]  # [{"id": ..., "version": ...}]


class Library(_M):
    schema_: Literal["saics.library/7"] = Field(LIBRARY_SCHEMA, alias="schema")
    track_schema: str = SCHEMA
    generated: str
    tracks: list[LibraryTrack]
    groups: dict[str, LibraryGroup]
    neighbours: dict[str, list[dict]] = {}  # P4: group id -> top-K compatible groups


class PortalEdge(_M):
    """Instead of playing bar `from_bar`, continue at bar `to_bar` of track `to` (downbeats)."""

    from_bar: int
    to: str  # track id
    to_bar: int
    score: float
    pair: str  # section kinds, e.g. "chorus → chorus"
    context: float  # mean bar similarity over the 4 bars before and after the seam
    harmony: float  # mean absolute-chroma similarity over the same bars
    same_group: bool  # another version of the same song: only used when Forever is on
    two_way: bool  # the reverse portal exists too
    offset_ms: float = 0.0  # shift of the landing that puts its first beat on the outgoing grid


class PortalTrack(_M):
    file: str
    group: str
    bpm: float
    camelot: str
    sections: list[str]  # kind per bundle section: intro/verse/chorus/break/inst/outro
    bars: int
    entries: list[int]  # landing bars for fallback cuts, best first (always ends with 0)
    break_exits: list[int]  # bars where a break starts: a fallback cut is natural there
    portals: list[PortalEdge]
    level_out: list[float] = []  # dB of the second before each downbeat, after gain_db (seams)
    level_in: list[float] = []  # dB of the second after each downbeat
    walkable: bool = True  # False: Infinite Ride never goes here; still pickable as a version


class PortalGraph(_M):
    schema_: Literal["saics.portals/2"] = Field(PORTALS_SCHEMA, alias="schema")
    generated: str
    tracks: dict[str, PortalTrack]


class JukeboxTrack(_M):
    """What the phone's Jukebox planner needs per song beyond portals.json (saics.jukebox)."""

    final_from: int  # first bar of the final stretch (after the last jump-back)
    cut_at: int  # bar of a planned cut out of the song: last phrase of the final stretch
    bar_s: float  # mean bar length in seconds (from the downbeats)


class JukeboxIndex(_M):
    schema_: Literal["saics.jukebox/1"] = Field(JUKEBOX_SCHEMA, alias="schema")
    generated: str
    tracks: dict[str, JukeboxTrack]
