import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import SaicsPlayer from "../../modules/saics-player";
import { Mono, Narrow, Head, useK, Word } from "../obi";
import { counted } from "../names";
import { useLibrary, usePlayerState } from "../usePlayer";
import { norm, sides, songsOf, suggestions } from "../versus";
import { color, font } from "../theme/tokens";

/** Artist vs Artist: two names, their songs taking turns. Artists come from the songs' names. */
export default function Versus() {
  const router = useRouter();
  const k = useK();
  const state = usePlayerState();
  const { tracks } = useLibrary();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [which, setWhich] = useState<"a" | "b">("a");

  // Start from the last pair, once: emptied fields stay empty.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !state) return;
    seeded.current = true;
    if (state.versus) {
      setA(state.versus.a);
      setB(state.versus.b);
      setWhich("b");
    }
  }, [state]);

  const names = useMemo(() => suggestions(tracks).filter((x) => x.songs > 1).slice(0, 80), [tracks]);
  const typed = which === "a" ? a : b;
  const shown = useMemo(() => names.filter((x) => !typed || norm(x.name).includes(norm(typed))).slice(0, 30), [names, typed]);
  const split = useMemo(() => sides(tracks, a, b), [tracks, a, b]);
  const countA = useMemo(() => songsOf(tracks, a), [tracks, a]);
  const countB = useMemo(() => songsOf(tracks, b), [tracks, b]);
  const why = !a.trim() || !b.trim() ? "Pick two artists."
    : norm(a) === norm(b) ? "Pick two different artists."
    : !countA ? `No songs by ${a}.` : !countB ? `No songs by ${b}.`
    : !split ? "Their songs are all duets: pick another." : "";

  function play() {
    if (!split) return;
    SaicsPlayer.startVersus(a.trim(), b.trim(), split.a.map((t) => t.uri), split.b.map((t) => t.uri)).catch(() => {});
    router.replace("/now-playing");
  }

  function pick(name: string) {
    if (which === "a") {
      setA(name);
      setWhich("b");
    } else setB(name);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night, paddingHorizontal: 24 }}>
      <Head accessibilityRole="header" size={40 * k} style={{ marginTop: 18 }}>Artist vs Artist</Head>
      <Narrow style={{ marginTop: 4 }}>Two artists, their songs taking turns.</Narrow>

      <View style={s.row}>
        <TextInput maxFontSizeMultiplier={1.4} value={a} onChangeText={setA} onFocus={() => setWhich("a")} placeholder="First artist"
          placeholderTextColor={color.paperDim} style={[s.input, which === "a" && s.on]} accessibilityLabel="First artist" />
        <Mono>{a.trim() ? counted(countA, "song") : ""}</Mono>
      </View>
      <Head size={22} c={color.ember}>vs</Head>
      <View style={s.row}>
        <TextInput maxFontSizeMultiplier={1.4} value={b} onChangeText={setB} onFocus={() => setWhich("b")} placeholder="Second artist"
          placeholderTextColor={color.paperDim} style={[s.input, which === "b" && s.on]} accessibilityLabel="Second artist" />
        <Mono>{b.trim() ? counted(countB, "song") : ""}</Mono>
      </View>

      <View style={[s.row, { marginTop: 8 }]}>
        <Word label="Play" size={22} on={!!split} disabled={!split} onPress={play} />
        <Word label="Back" size={19} onPress={() => router.back()} />
      </View>
      {why ? <Narrow accessibilityLiveRegion="polite" c={color.paperDim}>{why}</Narrow> : null}

      <Mono style={{ marginTop: 18 }}>{names.length ? "From your song names" : "No artists in your song names yet"}</Mono>
      <FlatList
        data={shown}
        keyExtractor={(x) => x.name}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <View style={s.row}>
            <Word label={item.name} accessibilityLabel={`${item.name}, ${counted(item.songs, "song")}`} size={19} onPress={() => pick(item.name)} />
            <Mono>{item.songs}</Mono>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  input: { flex: 1, minHeight: 48, paddingVertical: 0, paddingHorizontal: 0, color: color.paper, fontFamily: font.narrow, fontSize: 20 },
  on: { color: color.ember },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 48 },
});
