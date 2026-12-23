import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import SaicsPlayer, { type Analysis, type JustPlayedRow, type MostPlayedRow, type PortalGroup, readingNote, type Track } from "../../modules/saics-player";
import { artistLine, counted, displayName, versionLabel } from "../names";
import { keyColor, MiniRecord, Mono, Narrow, Serif, useK, Word } from "../obi";
import { type SongGroup, useLibrary, usePlayerState } from "../usePlayer";
import { color, font } from "../theme/tokens";

type Filter = "all" | "key" | "tempo" | "pending";
const FILTERS: [Filter, string][] = [["all", "All"], ["key", "By key"], ["tempo", "By tempo"], ["pending", "Unread"]];
const ROW = 86;
const main = (g: SongGroup) => g.versions.find((v) => v.version === "original") ?? g.versions[0];
/** For searching: lower case, with accents and punctuation out, so "ecole" finds "École". */
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Records leaning out of a crate: they follow a slow curve down the screen, with no lines between. */
export default function Crate() {
  const router = useRouter();
  const state = usePlayerState();
  const { tracks, groups, loading } = useLibrary();
  const k = useK();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [portals, setPortals] = useState<PortalGroup[]>([]);
  const [recent, setRecent] = useState<JustPlayedRow[] | null>(null);
  const [most, setMost] = useState<MostPlayedRow[] | null>(null);
  const [hidden, setHidden] = useState<{ uri: string; title: string; version: string }[] | null>(null);
  const a = state?.analysis;
  const left = a ? a.queue.length + (a.current ? 1 : 0) : 0;
  const reading = left ? `READING ON THE PHONE · ${left} LEFT${a?.current ? ` · ${Math.round(a.progress * 100)}% OF THIS ONE` : ""}` : null;

  const trackId = state?.trackId;
  useEffect(() => {
    if (trackId) SaicsPlayer.getPortalsFrom(trackId).then(setPortals).catch(() => setPortals([]));
    else setPortals([]);
  }, [trackId]);

  const shown = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    let out = groups;
    if (words.length) {
      // Every word has to appear somewhere in the song: its name, a version, a key or a tempo.
      out = out.filter((g) => {
        const text = fold([g.name, ...g.versions.flatMap((v) => [v.title, v.version, v.file, v.camelot, v.bpm ? String(Math.round(v.bpm)) : ""])].join(" "));
        return words.every((w) => text.includes(w));
      });
    }
    if (filter === "pending") out = out.filter((g) => g.versions.every((v) => !v.trackId));
    if (filter === "key") out = [...out].sort((a, b) => main(a).camelot.localeCompare(main(b).camelot, undefined, { numeric: true }));
    if (filter === "tempo") out = [...out].sort((a, b) => main(a).bpm - main(b).bpm);
    return out;
  }, [groups, q, filter]);

  // Always the same two lines, whatever is playing: a header that grew and shrank with each song
  // pushed every row below it, so picking a song dragged the list along under the finger.
  const header = q ? undefined : (
    <View style={s.portals}>
      <Mono c={color.vermilion} numberOfLines={1}>{state?.title ? `PORTALS FROM ${displayName(state.title).title.toUpperCase()}` : " "}</Mono>
      <Narrow numberOfLines={1}>{portals.length ? portals.map((p) => displayName(p.title).title).join(", ") : state?.title ? "None yet" : " "}</Narrow>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 24, paddingTop: 14 }}>
        <View style={s.head}>
          <Serif accessibilityRole="header" size={44 * k}>The crate</Serif>
          <Word label="Groups" size={17} onPress={() => router.push("/groups")} />
        </View>
        <Mono>{loading ? "LOADING…" : `${counted(groups.length, "SONG")} · ${counted(tracks.length, "VERSION")}`}</Mono>
        {reading ? <Mono c={color.vermilion}>{reading}</Mono> : null}
        {state?.experiments ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18, marginTop: 6 }}>
            <Word label="Just played" size={17} on={!!recent} accessibilityHint="New: the last 20 songs you heard, newest first"
              onPress={() => (recent ? setRecent(null) : SaicsPlayer.getJustPlayed().then((r) => { setMost(null); setHidden(null); setRecent(r); }).catch(() => {}))} />
            <Word label="Most played" size={17} on={!!most} accessibilityHint="New: the 15 songs you played most"
              onPress={() => (most ? setMost(null) : SaicsPlayer.getMostPlayed().then((r) => { setRecent(null); setHidden(null); setMost(r); }).catch(() => {}))} />
            <Word label="Hidden" size={17} on={!!hidden} accessibilityHint="New: the songs you marked Not again; bring any back"
              onPress={() => (hidden ? setHidden(null) : SaicsPlayer.getHidden().then((r) => { setRecent(null); setMost(null); setHidden(r); }).catch(() => {}))} />
          </View>
        ) : null}
        {recent ? <JustPlayed rows={recent} /> : null}
        {most ? <MostPlayed rows={most} /> : null}
        {hidden ? <HiddenSongs rows={hidden} onBack={(uri) => SaicsPlayer.toggleNotAgain(uri).then(() => SaicsPlayer.getHidden()).then(setHidden).catch(() => {})} /> : null}
        <View style={s.search}>
          <Svg width={20} height={20} viewBox="0 0 20 20">
            <Circle cx={8.5} cy={8.5} r={6} fill="none" stroke={color.vermilion} strokeWidth={2} />
            <Path d="M13 13l5 5" stroke={color.vermilion} strokeWidth={2} strokeLinecap="round" />
          </Svg>
          <TextInput maxFontSizeMultiplier={1.4} value={q} onChangeText={setQ} placeholder="Search songs" placeholderTextColor={color.paperDim} returnKeyType="search" autoCorrect={false} style={s.input} accessibilityLabel="Search songs" />
          {q ? <Word label="×" size={24} accessibilityLabel="Clear the search" style={{ width: 44, alignItems: "center" }} onPress={() => setQ("")} /> : null}
        </View>
        <View style={s.filters}>
          {FILTERS.map(([id, label]) => <Word key={id} label={label} size={16} on={filter === id} onPress={() => setFilter(id)} />)}
        </View>
      </View>

      <FlatList
        data={shown}
        keyExtractor={(g) => g.id}
        ListHeaderComponent={header}
        ListEmptyComponent={loading ? undefined : <Narrow style={{ paddingHorizontal: 24 }}>{q ? `Nothing in the crate for “${q}”.` : tracks.length ? "Nothing here." : "No songs in your music folder. To pick another one, swipe left to the button map and scroll down to Music folder."}</Narrow>}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 12 }}
        initialNumToRender={10}
        windowSize={7}
        renderItem={({ item, index }) => (
          <Row group={item} index={index} analysis={state?.analysis} open={open === item.id} onToggle={() => setOpen(open === item.id ? null : item.id)} next={!!state?.experiments} />
        )}
      />
      <MiniRecord state={state} />
    </SafeAreaView>
  );
}

function Row({ group, index, analysis, open, onToggle, next }: { group: SongGroup; index: number; analysis?: Analysis; open: boolean; onToggle: () => void; next: boolean }) {
  const m = main(group);
  const n = group.versions.length;
  const analysed = group.versions.some((v) => v.trackId);
  const artist = artistLine(group.name || m.title, displayName(m.title).artist);
  const dx = Math.round(-46 + 34 * Math.sin(index * 0.82));
  const note = analysed
    ? [m.camelot || (m.bpm ? `${Math.round(m.bpm)} BPM` : ""), artist, n > 1 ? `${n} versions` : ""].filter(Boolean).join(" · ")
    : readingNote(m.path, analysis);
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => (n > 1 ? onToggle() : SaicsPlayer.playTrack(m.uri))}
        onLongPress={next ? () => SaicsPlayer.playNext(m.uri).catch(() => {}) : undefined} accessibilityHint={next ? "Hold: play this song next" : undefined}
        style={({ pressed }) => [{ height: ROW, opacity: pressed ? 0.65 : 1 }]}>
        <Svg width={112} height={112} viewBox="0 0 120 120" style={{ position: "absolute", left: dx, top: -13 }}>
          <Circle cx={60} cy={60} r={58} fill={color.vinyl} stroke={color.groove} />
          <Circle cx={60} cy={60} r={46} fill="none" stroke={color.groove} />
          <Circle cx={60} cy={60} r={36} fill="none" stroke={color.groove} />
          <Circle cx={60} cy={60} r={20} fill={analysed ? keyColor(m.camelot) : color.unread} />
          <Circle cx={60} cy={60} r={3} fill={color.night} />
        </Svg>
        <View style={{ position: "absolute", left: dx + 124, right: 16, top: 14 }}>
          <Serif size={21} numberOfLines={1}>{displayName(group.name || m.title).title}</Serif>
          <Mono c={analysed ? color.paperDim : color.vermilion} style={{ marginTop: 3 }}>{note}</Mono>
        </View>
      </Pressable>
      {open ? group.versions.map((v) => <Pressing key={v.uri} track={v} analysis={analysis} left={dx + 124} next={next} />) : null}
    </View>
  );
}

function Pressing({ track, analysis, left, next }: { track: Track; analysis?: Analysis; left: number; next: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => SaicsPlayer.playTrack(track.uri)}
      onLongPress={next ? () => SaicsPlayer.playNext(track.uri).catch(() => {}) : undefined} accessibilityHint={next ? "Hold: play this version next" : undefined} style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", paddingLeft: left, paddingRight: 16, opacity: pressed ? 0.6 : 1 })}>
      <Serif size={17} numberOfLines={1}>{versionLabel(track.version)}</Serif>
      <Mono>{track.trackId ? `${Math.round(track.bpm)} BPM · ${track.camelot || "phone"}` : readingNote(track.path, analysis)}</Mono>
    </Pressable>
  );
}

const s = StyleSheet.create({
  portals: { paddingHorizontal: 24, paddingBottom: 10, height: 62, justifyContent: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  search: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 },
  input: { flex: 1, minHeight: 48, paddingHorizontal: 0, paddingVertical: 0, color: color.paper, fontFamily: font.narrow, fontSize: 20 },
  filters: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 },
  portal: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 34 },
});

/** Just played (Round 4 experiment): the last songs heard, newest first; a tap plays one again. */
function JustPlayed({ rows }: { rows: JustPlayedRow[] }) {
  if (!rows.length) return <Mono style={{ marginTop: 10 }}>Nothing yet: a song joins after 30 s.</Mono>;
  return (
    <View style={{ marginTop: 10 }}>
      {rows.map((r) => {
        const n = displayName(r.title);
        return (
          <Pressable key={r.uri} accessibilityRole="button" onPress={() => SaicsPlayer.playTrack(r.uri)}
            style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
            <Narrow numberOfLines={1}>{n.title}</Narrow>
            <Mono>{[n.artist, versionLabel(r.version), ago(r.at)].filter(Boolean).join(", ")}</Mono>
          </Pressable>
        );
      })}
    </View>
  );
}

function ago(at: number): string {
  const m = Math.round((Date.now() - at) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

/** Most played (Round 4 experiment): the 15 songs played most; a tap plays one. */
function MostPlayed({ rows }: { rows: MostPlayedRow[] }) {
  if (!rows.length) return <Mono style={{ marginTop: 10 }}>Nothing yet: a song counts after 30 s.</Mono>;
  return (
    <View style={{ marginTop: 10 }}>
      {rows.map((r) => {
        const n = displayName(r.title);
        return (
          <Pressable key={r.uri} accessibilityRole="button" onPress={() => SaicsPlayer.playTrack(r.uri)}
            style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
            <Narrow numberOfLines={1}>{n.title}</Narrow>
            <Mono>{[n.artist, r.plays === 1 ? "1 play" : String(r.plays) + " plays"].filter(Boolean).join(", ")}</Mono>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Not again's list (Round 4 experiment): the hidden songs; a tap brings one back to stations and the walk. */
function HiddenSongs({ rows, onBack }: { rows: { uri: string; title: string }[]; onBack: (uri: string) => void }) {
  if (!rows.length) return <Mono style={{ marginTop: 10 }}>Nothing hidden. "Not again" on Now Playing hides a song.</Mono>;
  return (
    <View style={{ marginTop: 10 }}>
      {rows.map((r) => {
        const n = displayName(r.title);
        return (
          <Pressable key={r.uri} accessibilityRole="button" accessibilityHint="Let stations and the walk play this song again" onPress={() => onBack(r.uri)}
            style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
            <Narrow numberOfLines={1}>{n.title}</Narrow>
            <Mono>{[n.artist, "Bring back"].filter(Boolean).join(", ")}</Mono>
          </Pressable>
        );
      })}
    </View>
  );
}
