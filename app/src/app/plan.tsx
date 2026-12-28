import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import SaicsPlayer, { JUKEBOX, type JukeboxInclude, type JukeboxPin, type JukeboxRow, type Track } from "../../modules/saics-player";
import { displayName, versionLabel } from "../names";
import { canStart, includeAnywhere, placePin, stillPinned, tooAlike, unshown } from "../slots";
import { keyColor, Mono, Narrow, Head, useK, Word } from "../obi";
import { type SongGroup, useLibrary, usePlayerState } from "../usePlayer";
import { color, font, target } from "../theme/tokens";

const main = (g: SongGroup) => g.versions.find((v) => v.version === "original") ?? g.versions[0];
const fold = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const newSeed = () => 1 + Math.floor(Math.random() * 2147483646);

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
  const [addFor, setAddFor] = useState<"pin" | "include">("pin");
  const [includes, setIncludes] = useState<JukeboxInclude[]>([]);
  const [avoid, setAvoid] = useState<Record<string, string[]>>({}); // rerolled songs kept out of a slot
  const [seed, setSeed] = useState(newSeed); // another seed, another good order
  const lastReroll = useRef<JukeboxRow | null>(null);
  const rerolling = useRef<{ before: JukeboxRow[]; left: number } | null>(null); // Reroll all: draws left
  const [ranging, setRanging] = useState<string | null>(null); // uri whose include range is being typed
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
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
    setIncludes(state.jukeboxIncludes ?? []);
    setAvoid(state.jukeboxAvoid ?? {});
    if (playing && state.jukeboxSeed) setSeed(state.jukeboxSeed); // the ride's own order, until asked for another
  }, [state, pins, playing]);

  // Re-plan on every change.
  useEffect(() => {
    if (!pins) return;
    if (playing) { // a refused Re-plan's reason goes once the plan is changed
      setError(null);
      return;
    }
    if (!pins.length && !includes.length) {
      setRows([]);
      setError(null);
      return;
    }
    let live = true;
    SaicsPlayer.planJukebox(pins, completions, { includes, avoid, seed })
      .then((r) => {
        if (!live) return;
        const all = rerolling.current;
        if (all && all.left > 0 && tooAlike(all.before, r)) { // hardly a new order: draw again
          all.left--;
          setSeed(newSeed());
          return;
        }
        rerolling.current = null;
        setRows(r);
        setError(null);
        // An included song with nowhere else to go stays where it is: take that reroll back and say so.
        const was = lastReroll.current;
        lastReroll.current = null;
        if (was && r.some((x) => x.included && x.slot === was.slot && x.trackId === was.trackId)) {
          setAvoid((a) => {
            const { [was.slot]: here = [], ...rest } = a;
            const left = here.filter((t) => t !== was.trackId);
            return left.length ? { ...rest, [was.slot]: left } : rest;
          });
          setNote(`${displayName(was.title).title} has nowhere else to go. Give it more slots to move in.`);
        }
      })
      .catch((e) => { if (live) { rerolling.current = null; setError(String(e?.message ?? e)); } });
    return () => { live = false; };
  }, [pins, includes, avoid, seed, completions, playing]);

  const nowSlot = playing ? state!.jukebox!.slot : 0;
  // While it plays, the live plan (from the slot playing); edits apply with Re-plan.
  const shown: JukeboxRow[] = playing ? state!.jukebox!.plan ?? [] : rows;

  // Pins the list can't show (refused, or waiting for Re-plan), so that they can be seen and taken off.
  const waiting = playing || error ? unshown(pins ?? [], shown, (u) => versionOf.get(u)?.trackId, nowSlot) : [];
  const pinnedNow = (r: JukeboxRow) => stillPinned(pins ?? [], r, (u) => versionOf.get(u)?.trackId);
  const later = () => { if (playing) setNote("Press Re-plan to hear the change."); };

  // The phone's Back closes the search, not the whole plan.
  useEffect(() => {
    if (!adding) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeSearch();
      return true;
    });
    return () => sub.remove();
  }, [adding]);

  function closeSearch() {
    setPick(null);
    setAdding(false);
    setQ("");
  }

  function unpin(uri: string) {
    setPins((p) => (p ?? []).filter((x) => x.uri !== uri));
    later();
  }

  const found = useMemo(() => {
    const words = fold(q).split(" ").filter(Boolean);
    if (!words.length) return [];
    return groups.filter((g) => {
      const text = fold([g.name, ...g.versions.flatMap((v) => [v.title, v.version, v.file])].join(" "));
      return words.every((w) => text.includes(w)) && g.versions.some((v) => v.trackId);
    }).slice(0, 12);
  }, [groups, q]);

  function move(uri: string, by: number) {
    later();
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
    if (addFor === "include") {
      include(uri);
      return;
    }
    setPins((p) => {
      const list = p ?? [];
      if (list.some((x) => x.uri === uri)) return list;
      // Two after the last pin, and never in a slot that has already played (mid-ride).
      const last = Math.max(nowSlot, ...list.map((x) => x.slot));
      return [...list, { uri, slot: last > 0 ? last + 2 : 1 }];
    });
    closeSearch();
    later();
  }

  /** A song to play somewhere in the slots still open, in any order with the other included ones. */
  function include(uri: string) {
    const from = Math.max(1, nowSlot + 1);
    setIncludes((l) => includeAnywhere(l, uri, from));
    closeSearch();
    later();
  }

  function typeRange(uri: string) {
    setRanging(null);
    const low = Math.max(1, nowSlot + 1);
    let a = Math.max(low, Math.round(Number(fromText) || low)); // 0 or blank: the first open slot
    let b = Math.max(low, Math.round(Number(toText) || a));
    if (a > b) [a, b] = [b, a];
    setIncludes((l) => l.map((x) => (x.uri === uri ? { ...x, from: Math.min(a, 999), to: Math.min(b, 999) } : x)));
  }

  /** Another song in this slot: the one there now stays out of it (an included one plays elsewhere in its range). */
  function reroll(r: JukeboxRow) {
    lastReroll.current = r;
    setNote(null);
    setAvoid((a) => ({ ...a, [r.slot]: [...(a[r.slot] ?? []), r.trackId] }));
    if (playing) setNote("Press Re-plan to hear the change. The songs next to it may change too, to keep the flow.");
  }

  /** Another order for every song that isn't pinned. */
  function rerollAll() {
    rerolling.current = playing ? null : { before: rows, left: 2 };
    setSeed(newSeed());
    setNote(playing ? "Press Re-plan to hear the new order." : null);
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
    SaicsPlayer.startJukebox(blind ? [] : pins ?? [], completions, blind ? { includes: [], avoid: {}, seed } : { includes, avoid, seed })
      .then(() => router.replace("/now-playing"))
      .catch((e) => setError(String(e?.message ?? e)));
  }

  const portals = shown.filter((r) => r.handoff === "portal").length;
  const cuts = shown.filter((r) => r.handoff === "cut").length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 24, paddingTop: 14, paddingBottom: 6 }}>
        <Head accessibilityRole="header" size={44 * k}>Plan the{"\n"}Jukebox</Head>
        <Mono numberOfLines={2} style={{ marginTop: 6 }}>
          {playing ? `NOW IN SLOT ${nowSlot} · ` : ""}PINNED SONGS KEEP THEIR TURN · SKIPS COUNT
        </Mono>
        <View style={s.line}>
          <Narrow>Each song plays</Narrow>
          <Word label="−" size={22} onPress={() => setCompletions((c) => Math.max(1, c - 1))} accessibilityLabel="Fewer times" style={s.step} />
          <Head size={22}>{completions}</Head>
          <Word label="+" size={22} onPress={() => setCompletions((c) => Math.min(5, c + 1))} accessibilityLabel="More times" style={s.step} />
          <Narrow>{completions === 1 ? "time" : "times"} through</Narrow>
        </View>
      </View>

      {adding ? (
        <View style={{ flex: 1, paddingHorizontal: 24 }}>
          <View style={s.searchRow}>
            <TextInput maxFontSizeMultiplier={1.4} autoFocus value={q} onChangeText={setQ} placeholder="Find a song" accessibilityLabel="Find a song" placeholderTextColor={color.unread}
              style={s.search} />
            {/* up here: at the bottom the keyboard covers it */}
            <Word label={pick ? "Other songs" : "Cancel"} onPress={() => (pick ? setPick(null) : closeSearch())} />
          </View>
          {pick ? (
            <FlatList
              data={playable(pick)}
              contentContainerStyle={s.overKeyboard}
              keyExtractor={(v) => v.uri}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={<Mono style={{ marginBottom: 4 }}>Which version of {displayName(pick.name).title}?</Mono>}
              renderItem={({ item }) => (
                <Pressable onPress={() => add(item.uri)} accessibilityRole="button" style={({ pressed }) => [s.found, { opacity: pressed ? 0.6 : 1 }]}>
                  <Head size={17} numberOfLines={2}>{displayName(item.title).title}</Head>
                  <Mono>{versionLabel(item.version)}, {Math.round(item.bpm)} bpm, <Mono c={keyColor(item.camelot)}>{item.camelot}</Mono></Mono>
                </Pressable>
              )}
            />
          ) : (
            <FlatList
              data={found}
              contentContainerStyle={s.overKeyboard}
              ListEmptyComponent={q.trim() ? <Narrow>{`No song that can be planned matches “${q.trim()}”.`}</Narrow> : undefined}
              keyExtractor={(g) => g.id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable onPress={() => choose(item)} accessibilityRole="button" style={({ pressed }) => [s.found, { opacity: pressed ? 0.6 : 1 }]}>
                  <Head size={19} numberOfLines={2}>{displayName(item.name).title}</Head>
                  <Mono>{playable(item).length > 1 ? `${playable(item).length} versions, choose one` : `${Math.round(main(item).bpm)} bpm, ${main(item).camelot}`}</Mono>
                </Pressable>
              )}
            />
          )}
        </View>
      ) : (
        <FlatList
          ref={list}
          data={shown}
          keyExtractor={(r) => `${r.slot}`}
          contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 8, paddingBottom: editing ? 900 : 8 }}
          onScrollToIndexFailed={() => {}}
          ListEmptyComponent={error ? undefined : <Narrow>{pins?.length || includes.length ? "Planning…" : "Pin a song to a slot. The songs between are chosen so each one flows into the next."}</Narrow>}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={error || note || waiting.length || includes.length || Object.keys(avoid).length ? (
            <View style={{ marginBottom: 8 }}>
              {error ? <Narrow c={color.ember}>{error}</Narrow> : null}
              {note ? <Narrow c={color.paperDim}>{note}</Narrow> : null}
              {waiting.map((x) => (
                <View key={`pin ${x.uri}`} style={s.inc}>
                  <View style={{ flex: 1 }}>
                    <Head size={17} numberOfLines={2}>{displayName(versionOf.get(x.uri)?.title ?? x.uri).title}</Head>
                    <Mono c={color.ember}>{`PINNED · SLOT ${x.slot}${playing ? " · AFTER RE-PLAN" : ""}`}</Mono>
                  </View>
                  <Word label="×" size={22} onPress={() => unpin(x.uri)} accessibilityLabel="Unpin" style={s.step} />
                </View>
              ))}
              {includes.map((x) => (
                <View key={x.uri} style={s.inc}>
                  <View style={{ flex: 1 }}>
                    <Head size={17} numberOfLines={2}>{displayName(versionOf.get(x.uri)?.title ?? x.uri).title}</Head>
                    {ranging === x.uri ? (
                      <View style={s.line}>
                        <Narrow>Somewhere from slot</Narrow>
                        <TextInput maxFontSizeMultiplier={1.4} autoFocus value={fromText} onChangeText={(t) => setFromText(t.replace(/[^0-9]/g, "").slice(0, 3))}
                          keyboardType="number-pad" selectTextOnFocus accessibilityLabel="First slot" style={s.rangeInput} />
                        <Narrow>to</Narrow>
                        <TextInput maxFontSizeMultiplier={1.4} value={toText} onChangeText={(t) => setToText(t.replace(/[^0-9]/g, "").slice(0, 3))}
                          keyboardType="number-pad" returnKeyType="done" selectTextOnFocus onSubmitEditing={() => typeRange(x.uri)}
                          accessibilityLabel="Last slot" style={s.rangeInput} />
                        <Word label="OK" onPress={() => typeRange(x.uri)} />
                      </View>
                    ) : (
                      <Pressable onPress={() => { setFromText(String(x.from)); setToText(String(x.to)); setRanging(x.uri); }}
                        accessibilityRole="button" accessibilityLabel={`Included between slots ${x.from} and ${x.to}. Change the range`} hitSlop={8}>
                        <Mono c={color.paper} style={s.slotTap}>{x.from === x.to ? `INCLUDED · SLOT ${x.from}` : `INCLUDED · ANY ORDER, SLOTS ${x.from}–${x.to}`}</Mono>
                      </Pressable>
                    )}
                  </View>
                  <Word label="×" size={22} onPress={() => { setIncludes((l) => l.filter((y) => y.uri !== x.uri)); setRanging(null); }}
                    accessibilityLabel="Don't include" style={s.step} />
                </View>
              ))}
              {Object.keys(avoid).length ? (
                <Word label="Undo rerolls" onPress={() => setAvoid({})} accessibilityLabel="Undo every reroll" />
              ) : null}
            </View>
          ) : undefined}
          renderItem={({ item, index }) => (
            <View style={[s.row, item.slot === nowSlot && { opacity: 0.55 }]}>
              {pinnedNow(item) && item.uri && item.slot > nowSlot ? (
                editing === item.uri ? (
                  <TextInput maxFontSizeMultiplier={1.4} autoFocus value={slotText} onChangeText={(t) => setSlotText(t.replace(/[^0-9]/g, "").slice(0, 3))}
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
                    <Mono size={22} c={color.ember} style={[s.slot, s.slotTap]}>{item.slot}</Mono>
                  </Pressable>
                )
              ) : (
                <Mono size={22} c={item.pinned ? color.ember : color.paperDim} style={s.slot}>{item.slot}</Mono>
              )}
              <View style={{ flex: 1 }}>
                <Head size={item.pinned ? 21 : 18} c={item.pinned ? color.paper : color.paperDim} numberOfLines={2}>{displayName(item.title).title}</Head>
                <Mono c={item.pinned ? color.ember : color.paperDim}>
                  {item.slot === nowSlot ? "Playing, " : ""}{item.pinned ? (item.slot <= nowSlot || pinnedNow(item) ? "pinned" : "unpinned") : item.included ? "included" : "bridge"}{item.uri && versionOf.get(item.uri) && versionOf.get(item.uri)!.version !== "original" ? `, ${versionLabel(versionOf.get(item.uri)!.version)}` : ""}, {Math.round(item.bpm)} bpm, <Mono c={keyColor(item.camelot)}>{item.camelot}</Mono>
                </Mono>
                {item.handoff ? (
                  <Mono c={item.handoff === "portal" ? color.paper : color.unread} style={{ marginTop: 2 }}>
                    ↓ {item.handoff === "portal" ? `Portal ${item.score.toFixed(2)}` : "Cut on the phrase"}
                  </Mono>
                ) : null}
                {/* under the text: beside it they left the title nine letters */}
                {pinnedNow(item) && item.uri && item.slot > nowSlot ? (
                  <View style={s.moves}>
                    <Word label="‹" size={24} onPress={() => move(item.uri!, -1)} accessibilityLabel="Earlier" style={s.step} />
                    <Word label="›" size={24} onPress={() => move(item.uri!, 1)} accessibilityLabel="Later" style={s.step} />
                    <Word label="×" size={22} onPress={() => unpin(item.uri!)} accessibilityLabel="Unpin" style={s.step} />
                  </View>
                ) : null}
              </View>
              {!item.pinned && item.slot > nowSlot && item.trackId ? (
                <Word label="↻" size={22} onPress={() => reroll(item)} accessibilityLabel={item.included ? "Play this song in another slot" : "Another song here"} style={s.step} />
              ) : null}
            </View>
          )}
        />
      )}

      {!adding ? (
        <View style={{ paddingHorizontal: 24 }}>
          {shown.length ? (
            <View style={s.bar}>
              <Mono style={{ alignSelf: "center" }}>{portals} portal{portals === 1 ? "" : "s"}, {cuts} cut{cuts === 1 ? "" : "s"}</Mono>
              <Word label="Reroll all" onPress={rerollAll} accessibilityLabel="Another order for every song that isn't pinned" />
            </View>
          ) : null}
          <View style={s.bar}>
            <Word label="Pin a song" onPress={() => { setAddFor("pin"); setAdding(true); }} />
            <Word label="Include a song" onPress={() => { setAddFor("include"); setAdding(true); }} />
          </View>
          <View style={s.bar}>
            <Word label="Back" onPress={() => router.back()} />
            {!playing ? <Word label="Go in blind" onPress={() => start(true)} /> : null}
            <Word label={playing ? "Re-plan" : "Start"} on disabled={!canStart({ playing, error, asked: (pins?.length ?? 0) + includes.length })} onPress={() => start(false)} />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, marginTop: 6 },
  step: { minWidth: target.min, alignItems: "center" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 8 },
  overKeyboard: { paddingBottom: 380 }, // the last results scroll clear of the keyboard
  search: { flex: 1, fontFamily: font.narrow, fontSize: 20, color: color.paper, borderBottomWidth: 1, borderColor: color.groove, paddingVertical: 8 },
  found: { minHeight: 64, justifyContent: "center", paddingVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 76, paddingVertical: 6, gap: 12 },
  slot: { width: 44, textAlign: "right" },
  slotTap: { textDecorationLine: "underline" },
  slotInput: { fontFamily: font.text, fontSize: 22, color: color.ember, borderBottomWidth: 1, borderColor: color.vermilion, paddingVertical: 0 },
  moves: { flexDirection: "row", alignItems: "center", marginLeft: -18 },
  inc: { flexDirection: "row", alignItems: "center", minHeight: 64, paddingVertical: 4, gap: 8 },
  rangeInput: { fontFamily: font.text, fontSize: 18, color: color.paper, borderBottomWidth: 1, borderColor: color.paper, paddingVertical: 0, minWidth: 36, textAlign: "center" },
  bar: { flexDirection: "row", justifyContent: "space-between" },
});
