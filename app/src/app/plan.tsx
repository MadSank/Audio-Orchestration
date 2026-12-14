import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import SaicsPlayer, { JUKEBOX, type JukeboxPin, type JukeboxRow, type Track } from "../../modules/saics-player";
import { displayName, versionLabel } from "../names";
import { placePin } from "../slots";
import { keyColor, Mono, Narrow, Serif, useK, Word } from "../obi";
import { type SongGroup, useLibrary, usePlayerState } from "../usePlayer";
import { color, font, target } from "../theme/tokens";

const main = (g: SongGroup) => g.versions.find((v) => v.version === "original") ?? g.versions[0];
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Planned Jukebox: pin songs to their turn in the queue; the phone picks the songs between. */
export default function Plan() {
  const router = useRouter();
  const k = useK();
  const state = usePlayerState();
  const { groups } = useLibrary();
  const playing = state?.stationIndex === JUKEBOX && !!state?.jukebox;
  const [pins, setPins] = useState<JukeboxPin[] | null>(null);
  const [completions, setCompletions] = useState(2);
  const [rows, setRows] = useState<JukeboxRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState<SongGroup | null>(null); // a group whose version is being chosen
  const [editing, setEditing] = useState<string | null>(null); // uri whose slot is being typed
  const [slotText, setSlotText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const list = useRef<FlatList<JukeboxRow>>(null);
  const versionOf = useMemo(() => {
    const m = new Map<string, Track>();
    for (const g of groups) for (const v of g.versions) m.set(v.uri, v);
    return m;
  }, [groups]);
  const playable = (g: SongGroup) => g.versions.filter((v) => v.trackId);

  // Start from the saved plan.
  useEffect(() => {
    if (pins !== null || !state) return;
    const saved = Object.entries(state.jukeboxPins ?? {}).map(([slot, uri]) => ({ uri, slot: Number(slot) }));
    setPins(saved.sort((a, b) => a.slot - b.slot));
    setCompletions(state.jukeboxCompletions ?? 2);
  }, [state, pins]);

  // Re-plan on every change.
  useEffect(() => {
    if (!pins || playing) return;
    if (!pins.length) {
      setRows([]);
      setError(null);
      return;
    }
    let live = true;
    SaicsPlayer.planJukebox(pins, completions)
      .then((r) => { if (live) { setRows(r); setError(null); } })
      .catch((e) => { if (live) setError(String(e?.message ?? e)); });
    return () => { live = false; };
  }, [pins, completions, playing]);

  const nowSlot = playing ? state!.jukebox!.slot : 0;
  // While it plays, the live plan (from the slot playing); edits apply with Re-plan.
  const shown: JukeboxRow[] = playing ? state!.jukebox!.plan ?? [] : rows;

  const found = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    if (!words.length) return [];
    return groups.filter((g) => {
      const text = fold([g.name, ...g.versions.flatMap((v) => [v.title, v.version, v.file])].join(" "));
      return words.every((w) => text.includes(w)) && g.versions.some((v) => v.trackId);
    }).slice(0, 12);
  }, [groups, q]);

  function move(uri: string, by: number) {
    setPins((p) => {
      if (!p) return p;
      const others = new Set(p.filter((x) => x.uri !== uri).map((x) => x.slot));
      const me = p.find((x) => x.uri === uri)!;
      let slot = me.slot;
      // Skip slots that would sit next to another pin: pinned songs need a song between them.
      do slot += by; while (slot >= 1 && (others.has(slot) || others.has(slot - 1) || others.has(slot + 1)));
      if (slot < Math.max(1, nowSlot + 1)) return p;
      return p.map((x) => (x.uri === uri ? { ...x, slot } : x)).sort((a, b) => a.slot - b.slot);
    });
  }

  function add(uri: string) {
    setPins((p) => {
      const list = p ?? [];
      if (list.some((x) => x.uri === uri)) return list;
      // Two after the last pin, and never in a slot that has already played (mid-ride).
      const last = Math.max(nowSlot, ...list.map((x) => x.slot));
      return [...list, { uri, slot: last > 0 ? last + 2 : 1 }];
    });
    setQ("");
    setAdding(false);
    setPick(null);
  }

  function choose(g: SongGroup) {
    const vs = playable(g);
    if (vs.length > 1) setPick(g);
    else add((vs[0] ?? main(g)).uri);
  }

  function typeSlot(uri: string) {
    const want = Number(slotText.trim());
    setEditing(null);
    if (!slotText.trim()) return;
    setPins((p) => {
      if (!p) return p;
      const r = placePin(p, uri, want, Math.max(1, nowSlot + 1));
      setNote(r.exact || !Number.isFinite(want) || want < 1 ? null
        : `Slot ${Math.round(want)} ${Math.round(want) <= nowSlot ? "has already played" : "is next to another pinned song"}, so it went to ${r.slot}.`);
      return r.pins;
    });
  }

  function start(blind: boolean) {
    SaicsPlayer.startJukebox(blind ? [] : pins ?? [], completions)
      .then(() => router.replace("/now-playing"))
      .catch((e) => setError(String(e?.message ?? e)));
  }

  const portals = shown.filter((r) => r.handoff === "portal").length;
  const cuts = shown.filter((r) => r.handoff === "cut").length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 24, paddingTop: 14, paddingBottom: 6 }}>
        <Serif size={44 * k}>Plan the{"\n"}Jukebox</Serif>
        <Mono style={{ marginTop: 6 }}>
          {playing ? `NOW IN SLOT ${nowSlot} · ` : ""}PINNED SONGS KEEP THEIR TURN · SKIPS COUNT
        </Mono>
        <View style={s.line}>
          <Narrow>Each song plays</Narrow>
          <Word label="−" size={22} onPress={() => setCompletions((c) => Math.max(1, c - 1))} accessibilityLabel="Fewer times" style={s.step} />
          <Serif size={22}>{completions}</Serif>
          <Word label="+" size={22} onPress={() => setCompletions((c) => Math.min(5, c + 1))} accessibilityLabel="More times" style={s.step} />
          <Narrow>{completions === 1 ? "time" : "times"} through</Narrow>
        </View>
      </View>

      {adding ? (
        <View style={{ flex: 1, paddingHorizontal: 24 }}>
          <TextInput autoFocus value={q} onChangeText={setQ} placeholder="Find a song" placeholderTextColor={color.unread}
            style={s.search} />
          {pick ? (
            <FlatList
              data={playable(pick)}
              keyExtractor={(v) => v.uri}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={<Mono style={{ marginBottom: 4 }}>WHICH VERSION OF {displayName(pick.name).title.toUpperCase()}?</Mono>}
              renderItem={({ item }) => (
                <Pressable onPress={() => add(item.uri)} accessibilityRole="button" style={({ pressed }) => [s.found, { opacity: pressed ? 0.6 : 1 }]}>
                  <Serif size={17} numberOfLines={2}>{displayName(item.title).title}</Serif>
                  <Mono>{versionLabel(item.version).toUpperCase()} · {Math.round(item.bpm)} BPM · <Mono c={keyColor(item.camelot)}>{item.camelot}</Mono></Mono>
                </Pressable>
              )}
            />
          ) : (
            <FlatList
              data={found}
              keyExtractor={(g) => g.id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable onPress={() => choose(item)} accessibilityRole="button" style={({ pressed }) => [s.found, { opacity: pressed ? 0.6 : 1 }]}>
                  <Serif size={19} numberOfLines={1}>{displayName(item.name).title}</Serif>
                  <Mono>{playable(item).length > 1 ? `${playable(item).length} VERSIONS · CHOOSE ONE` : `${Math.round(main(item).bpm)} BPM · ${main(item).camelot}`}</Mono>
                </Pressable>
              )}
            />
          )}
          <Word label={pick ? "Other songs" : "Cancel"} onPress={() => (pick ? setPick(null) : (setAdding(false), setQ("")))} />
        </View>
      ) : (
        <FlatList
          ref={list}
          data={shown}
          keyExtractor={(r) => `${r.slot}`}
          contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 8, paddingBottom: editing ? 900 : 8 }}
          onScrollToIndexFailed={() => {}}
          ListEmptyComponent={<Narrow>{pins?.length ? "Planning…" : "Pin a song to a slot. The songs between are chosen so each one flows into the next."}</Narrow>}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={error || note ? (
            <View style={{ marginBottom: 8 }}>
              {error ? <Narrow c={color.vermilion}>{error}</Narrow> : null}
              {note ? <Narrow c={color.paperDim}>{note}</Narrow> : null}
            </View>
          ) : undefined}
          renderItem={({ item, index }) => (
            <View style={[s.row, item.slot === nowSlot && { opacity: 0.55 }]}>
              {item.pinned && item.uri && item.slot > nowSlot ? (
                editing === item.uri ? (
                  <TextInput autoFocus value={slotText} onChangeText={(t) => setSlotText(t.replace(/[^0-9]/g, "").slice(0, 3))}
                    keyboardType="number-pad" returnKeyType="done" selectTextOnFocus
                    onSubmitEditing={() => typeSlot(item.uri!)} onBlur={() => typeSlot(item.uri!)}
                    accessibilityLabel="Slot number" style={[s.slot, s.slotInput]} />
                ) : (
                  <Pressable onPress={() => {
                    setSlotText(String(item.slot));
                    setEditing(item.uri!);
                    setNote(null);
                    // Lift the row above the keyboard (the list doesn't shrink for it).
                    setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0, animated: true }), 50);
                  }}
                    accessibilityRole="button" accessibilityLabel={`Slot ${item.slot}. Type a slot number`} hitSlop={12}>
                    <Mono size={22} c={color.vermilion} style={[s.slot, s.slotTap]}>{item.slot}</Mono>
                  </Pressable>
                )
              ) : (
                <Mono size={22} c={item.pinned ? color.vermilion : color.paperDim} style={s.slot}>{item.slot}</Mono>
              )}
              <View style={{ flex: 1 }}>
                <Serif size={item.pinned ? 21 : 18} c={item.pinned ? color.paper : color.paperDim} numberOfLines={1}>{displayName(item.title).title}</Serif>
                <Mono c={item.pinned ? color.vermilion : color.paperDim}>
                  {item.slot === nowSlot ? "PLAYING · " : ""}{item.pinned ? "PINNED" : "BRIDGE"}{item.uri && versionOf.get(item.uri) && versionOf.get(item.uri)!.version !== "original" ? ` · ${versionLabel(versionOf.get(item.uri)!.version).toUpperCase()}` : ""} · {Math.round(item.bpm)} BPM · <Mono c={keyColor(item.camelot)}>{item.camelot}</Mono>
                </Mono>
                {item.handoff ? (
                  <Mono c={item.handoff === "portal" ? color.paper : color.unread} style={{ marginTop: 2 }}>
                    ↓ {item.handoff === "portal" ? `PORTAL ${item.score.toFixed(2)}` : "CUT ON THE PHRASE"}
                  </Mono>
                ) : null}
              </View>
              {item.pinned && item.uri && item.slot > nowSlot ? (
                <View style={s.moves}>
                  <Word label="‹" size={24} onPress={() => move(item.uri!, -1)} accessibilityLabel="Earlier" style={s.step} />
                  <Word label="›" size={24} onPress={() => move(item.uri!, 1)} accessibilityLabel="Later" style={s.step} />
                  <Word label="×" size={22} onPress={() => setPins((p) => (p ?? []).filter((x) => x.uri !== item.uri))} accessibilityLabel="Unpin" style={s.step} />
                </View>
              ) : null}
            </View>
          )}
        />
      )}

      {!adding ? (
        <View style={{ paddingHorizontal: 24 }}>
          {shown.length ? <Mono style={{ marginBottom: 4 }}>{portals} PORTAL{portals === 1 ? "" : "S"} · {cuts} CUT{cuts === 1 ? "" : "S"}</Mono> : null}
          <View style={s.bar}>
            <Word label="Pin a song" onPress={() => setAdding(true)} />
            <Word label={playing ? "Re-plan" : "Start"} on disabled={!!error || !pins?.length} onPress={() => start(false)} />
          </View>
          <View style={s.bar}>
            <Word label="Back" onPress={() => router.back()} />
            {!playing ? <Word label="Go in blind" onPress={() => start(true)} /> : null}
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  step: { minWidth: target.min, alignItems: "center" },
  search: { fontFamily: font.narrow, fontSize: 20, color: color.paper, borderBottomWidth: 1, borderColor: color.groove, paddingVertical: 8, marginBottom: 8 },
  found: { minHeight: 64, justifyContent: "center", paddingVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 76, paddingVertical: 6, gap: 12 },
  slot: { width: 44, textAlign: "right" },
  slotTap: { textDecorationLine: "underline" },
  slotInput: { fontFamily: font.mono, fontSize: 22, color: color.vermilion, borderBottomWidth: 1, borderColor: color.vermilion, paddingVertical: 0 },
  moves: { flexDirection: "row", alignItems: "center" },
  bar: { flexDirection: "row", justifyContent: "space-between" },
});
