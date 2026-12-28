import { useIsFocused, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, AppState, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import SaicsPlayer, { addListener, readingNote, type Timeline } from "../../modules/saics-player";
import { Lyrics, lyricMode, setLyricMode } from "../Lyrics";
import { modeLabel, nextMode, type LyricKind, type LyricMode } from "../lrc";
import { displayName, speedLabel, versionLabel } from "../names";
import { BigTitle, Narrow, PlayButton, SkipButton, useK, Word } from "../obi";
import { arcTime } from "../arc";
import { SeekLine } from "../SeekLine";
import { barFrac, secondsAt } from "../timeline";
import { Unwound } from "../Unwound";
import { usePlayerState } from "../usePlayer";
import { color } from "../theme/tokens";

let hinted = false; // how to move the picture: said once each time the app is opened

/** The song playing: paused it's a record, and Play unwinds it into the song's own shape. */
export default function NowPlaying() {
  const router = useRouter();
  const focused = useIsFocused();
  const state = usePlayerState();
  const [lyrics, setLyrics] = useState<LyricMode>(lyricMode);
  const [lyricKinds, setLyricKinds] = useState<ReadonlySet<LyricKind>>(new Set());
  const k = useK();
  const { width: W } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const name = displayName(state?.title ?? "");
  const portal = state?.nextPortal ?? null;
  const uri = state?.versions?.[(state?.versionIndex ?? 1) - 1]?.uri;

  const songKey = `${state?.path ?? ""}|${state?.version ?? ""}`;
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const get = () => SaicsPlayer.getTimeline().then((t) => {
      if (!alive) return;
      setTimeline(t);
      if (!t || !t.complete) timer = setTimeout(get, 3000); // the last bar settles once decoded
    }).catch(() => {});
    get();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [songKey]);

  // ── what just happened, for a moment ────────────────────────────────────────
  const [flash, setFlash] = useState<string | null>(null);
  const [hint, setHint] = useState(!hinted);
  useEffect(() => {
    hinted = true;
    const id = setTimeout(() => setHint(false), 7000);
    return () => clearTimeout(id);
  }, []);
  const pair = useRef("");
  useEffect(() => { if (portal) pair.current = portal.pair; }, [portal]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ahead = false;
    const say = (text: string) => {
      setFlash(text);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setFlash(null), 2500);
    };
    const sub = addListener("onAction", (a) => {
      if (a.action === "version") say(versionLabel(a.detail ?? ""));
      if (AppState.currentState !== "active") return;
      if (a.action === "jump-soon") ahead = (a.detail ?? "").split("|")[1] === "1";
      else if (a.action === "jump") say(ahead ? "Jumping ahead" : "Jumping back");
      else if (a.action === "portal") say((a.detail ?? "").startsWith("portal|") && pair.current ? "Same beat, new song" : "New song");
    });
    return () => {
      sub.remove();
      if (timer) clearTimeout(timer);
    };
  }, []);

  // A new song's title comes up out of the dark, as its shape does.
  const titleIn = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    titleIn.setValue(0);
    Animated.timing(titleIn, { toValue: 1, duration: 700, useNativeDriver: true }).start();
  }, [name.title, titleIn]);

  const portalAt = portal?.kind === "portal" && state?.bar != null && timeline
    ? secondsAt(timeline.bars, Math.floor(barFrac(timeline.bars, (state.position ?? 0) / 1000)) + portal.inBars) : null;
  const status = flash ?? (portal
    ? `${portal.kind === "cut" ? "Cut" : portal.kind === "back" ? "Back" : "Portal"} in ${portal.inBars} ${portal.inBars === 1 ? "bar" : "bars"}: ${displayName(portal.title).title}`
    : state?.title && state.jumpPoints == null ? `${readingNote(state.path, state.analysis)}, plays straight through`
    : state?.forever && state.jumpPoints === 0 ? "Forever, but no loop points in this song"
    : state?.forever ? `Forever, ${state.jumps ?? 0} ${state.jumps === 1 ? "jump" : "jumps"}` : state?.upNext ? "Up next: " + displayName(state.upNext).title + (state.upNextMore ? " (and " + state.upNextMore + " more)" : "")
      : state?.like ? "More like " + displayName(state.like).title
    : state?.arc ? `Tempo arc, ${state.arc.bpm} bpm, ${arcTime(state.arc.played, state.arc.minutes)}` : state?.station ?? "");
  const readings = [state?.bpm ? `${Math.round(state.bpm)} bpm` : "", state?.camelot ?? ""].filter(Boolean).join("  ");
  const by = [name.artist, state?.version ? versionLabel(state.version) : "", state?.speed && state.speed.name !== "Normal" ? speedLabel(state.speed) : ""].filter(Boolean).join(", ");

  return (
    <View style={{ flex: 1, backgroundColor: color.night, overflow: "hidden" }}>
      <Unwound showing={focused} touch title={name.title} line={readings} words={lyrics !== "off"} rise={lyrics === "off" ? 0.3 : 0.36} />

      <View pointerEvents="none" style={s.shade}>
        <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 1 100">
          <Defs>
            <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color.night} stopOpacity={0} />
              <Stop offset="0.34" stopColor={color.night} stopOpacity={0.6} />
              <Stop offset="1" stopColor={color.night} stopOpacity={0.92} />
            </LinearGradient>
          </Defs>
          <Rect width={1} height={100} fill="url(#shade)" />
        </Svg>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Back to stations" onPress={() => router.back()} style={[s.corner, { top: top + 4, left: 10 }]}>
        <Svg width={26} height={26} viewBox="0 0 26 26"><Path d="M16 5l-8 8 8 8" fill="none" stroke={color.paper} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Pressable>
      {hint ? (
        <Narrow size={15} importantForAccessibility="no" style={{ position: "absolute", top: top + 18, left: 64, right: 64, textAlign: "center" }}>Tap to see the whole song</Narrow>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={state?.liked ? "Liked" : "Like"} accessibilityState={{ selected: !!state?.liked }} onPress={() => uri && SaicsPlayer.toggleLike(uri)}
        style={[s.corner, { top: top + 4, right: 10 }]}>
        <Svg width={26} height={26} viewBox="0 0 24 24">
          <Path d="M12 20.5s-8-4.9-8-10.6C4 6.9 6.2 5 8.5 5c1.5 0 2.8.8 3.5 2 .7-1.2 2-2 3.5-2C17.8 5 20 6.9 20 9.9c0 5.7-8 10.6-8 10.6z"
            fill={state?.liked ? color.ember : "none"} stroke={state?.liked ? color.ember : color.paper} strokeWidth={2} strokeLinejoin="round" />
        </Svg>
      </Pressable>

      <View pointerEvents="box-none" style={[s.body, { left: 26 * k, right: 26 * k, bottom: bottom + 14 * k }]}>
        {lyrics !== "off" ? (
          <Lyrics trackId={state?.trackId} positionMs={state?.position ?? 0} playing={!!state?.isPlaying} k={k} mode={lyrics} onKinds={setLyricKinds} />
        ) : null}
        <Animated.View style={{ opacity: titleIn }}>
          <BigTitle title={name.title || "Nothing playing"} width={Math.min(640, W - 52 * k)} most={84 * k} room={(lyrics === "off" ? 190 : 150) * k} />
        </Animated.View>
        <View style={s.statusRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={by ? `${by}. Open versions` : "Open versions"} onPress={() => router.push("/versions")} style={{ flexShrink: 1, minHeight: 48, justifyContent: "center" }}>
            <Narrow c={color.paper} numberOfLines={1}>{by || "Versions"}</Narrow>
          </Pressable>
          <Narrow size={16} c={flash ? color.ember : color.paperDim} numberOfLines={2} accessibilityLiveRegion={flash ? "polite" : "none"} style={{ flex: 1, textAlign: "right" }}>{status}</Narrow>
          {portal && !flash ? <Word label="Stay" size={17} onPress={() => SaicsPlayer.stayPortal()} /> : null}
        </View>
        <SeekLine state={state} timeline={timeline} songKey={songKey} mark={portalAt} />
        <View style={s.transport}>
          <SkipButton dir="prev" label="Previous" size={64} onPress={() => SaicsPlayer.previous()} />
          <PlayButton state={state} size={76} />
          <SkipButton dir="next" label="Next: once for the next portal, twice for a new song" size={64} onPress={() => SaicsPlayer.simulatePress("NEXT")} />
        </View>
        <View style={[s.words, s.wrap, s.spread]}>
          <Word label="Forever" size={WORD} quiet on={state?.forever} onPress={() => SaicsPlayer.toggleForever()} />
          <Word label="Vinyl" size={WORD} quiet on={state?.vinyl} onPress={() => SaicsPlayer.toggleVinyl()} />
          <Word label={speedLabel(state?.speed)} size={WORD} quiet on={!!state?.speed && state.speed.name !== "Normal"} onPress={() => SaicsPlayer.cycleSpeed()}
            accessibilityHint="Steps through Slowed, Nightcore, 8D and the other sounds made from the song itself" />
          <Word label={modeLabel(lyrics)} size={WORD} quiet on={lyrics !== "off"} onPress={() => setLyrics(setLyricMode(lyrics === "off" ? "orig" : nextMode(lyrics, lyricKinds)))} />
        </View>
        {state?.experiments ? ( // the experiments' own row, so the words above keep to one line
          <View style={[s.words, s.wrap]}>
            {uri ? (
              <Word label={state.notAgain ? "Bring back" : "Not again"} size={WORD} quiet onPress={() => SaicsPlayer.toggleNotAgain(uri)}
                accessibilityHint={state.notAgain ? "Let stations and the walk play this song again" : "Keep this song out of stations and the walk, and move on"} />
            ) : null}
            <Word label={state.endsAt ? "Ends " + new Date(state.endsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "End on time"} size={WORD} quiet on={!!state.endsAt}
              onPress={() => SaicsPlayer.cycleEndOnTime()} accessibilityHint="5, 10, 20 or 30 minutes: the song reaches its real ending then, and pauses" />
            {(state.bpm ?? 0) > 0 && state.like !== state.title ? (
              <Word label="More like this" size={WORD} quiet onPress={() => SaicsPlayer.startLike()} accessibilityHint="A station of songs like this one, in key and tempo; this song carries on" />
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The words under the line: a size below the rest, so Nightcore and Lyrics fit on one line. */
const WORD = 16;

const s = StyleSheet.create({
  shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "58%" },
  corner: { position: "absolute", width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  body: { position: "absolute", maxWidth: 640 },
  statusRow: { flexDirection: "row", alignItems: "center", minHeight: 48, gap: 16 },
  words: { flexDirection: "row", gap: 28 },
  wrap: { flexWrap: "wrap", rowGap: 0 },
  spread: { justifyContent: "space-between", columnGap: 12 }, // four words on one line: Nightcore fits too
  transport: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 44, marginBottom: 4 },
});
