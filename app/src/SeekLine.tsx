import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, View } from "react-native";

import SaicsPlayer, { type PlayerState, type Timeline } from "../modules/saics-player";
import { Mono } from "./obi";
import { barsOn, clock, lineMove, secondsAt, stillWaiting, type Waiting } from "./timeline";
import { color, target } from "./theme/tokens";

const AHEAD_S = 4; // the line is driven this far ahead between the player's reports
const SWING_MS = 380; // a jump or a seek

/**
 * The song as one line. Holding it stops the sound (the player fades out and decides nothing); letting
 * go plays on from there, on the nearest downbeat. TalkBack: swipe up or down for four bars.
 */
export function SeekLine({ state, timeline, songKey, mark }: { state: PlayerState | null; timeline: Timeline | null; songKey: string; mark?: number | null }) {
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState<number | null>(null); // seconds, under the finger
  const at = useRef(new Animated.Value(0)).current; // 0 to 1
  const sync = useRef({ pos: 0, at: 0, playing: false, rate: 1, key: "", length: 0 });
  const pending = useRef<Waiting | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null); // its seconds, for the reading
  const holding = useRef<number | null>(null);
  const length = timeline?.duration ?? 0;
  const now = () => sync.current.pos + (sync.current.playing ? ((Date.now() - sync.current.at) / 1000) * sync.current.rate : 0);
  const part = useCallback((s: number) => (length > 0 ? Math.max(0, Math.min(1, s / length)) : 0), [length]);

  const run = useCallback((swing: boolean) => {
    if (swing) {
      Animated.timing(at, { toValue: part(now()), duration: SWING_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => finished && run(false));
    } else if (sync.current.playing) {
      Animated.timing(at, { toValue: part(now() + AHEAD_S * sync.current.rate), duration: AHEAD_S * 1000, easing: Easing.linear, useNativeDriver: true }).start();
    } else {
      at.stopAnimation();
      at.setValue(part(now()));
    }
  }, [at, part]);

  useEffect(() => {
    if (!state || !timeline || holding.current != null) return;
    const pos = state.position / 1000;
    if (pending.current) {
      if (stillWaiting(pending.current, { pos, key: songKey, playing: state.isPlaying }, Date.now())) return; // the line stays put
      pending.current = null;
      setWaiting(null);
    }
    const move = lineMove(sync.current, { key: songKey, length }, pos - now());
    sync.current = { pos, at: Date.now(), playing: state.isPlaying, rate: state.speed?.rate ?? 1, key: songKey, length };
    if (move === "set") {
      at.stopAnimation();
      at.setValue(part(pos));
    }
    run(move === "swing");
  }, [state, timeline, songKey, length, at, part, run]);

  const seek = useCallback((s: number) => {
    void SaicsPlayer.seek(s);
    pending.current = { pos: s, t: Date.now(), key: songKey };
    setWaiting(s);
    sync.current = { ...sync.current, pos: s, at: Date.now() };
    run(false);
  }, [run, songKey]);

  // The screen can close under a finger: let the sound go, or the player stays silent.
  useEffect(() => () => {
    if (holding.current != null) void SaicsPlayer.hold(false);
  }, []);

  const live = useRef({ width, length, seek });
  live.current = { width, length, seek };
  const pan = useMemo(() => {
    const to = (x: number) => {
      const s = Math.max(0, Math.min(1, x / Math.max(1, live.current.width))) * live.current.length;
      holding.current = s;
      setHeld(s);
      at.setValue(live.current.length > 0 ? s / live.current.length : 0);
    };
    const done = () => {
      const s = holding.current;
      holding.current = null;
      setHeld(null);
      if (s != null) live.current.seek(s);
      void SaicsPlayer.hold(false);
    };
    let from = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => live.current.length > 0,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        void SaicsPlayer.hold(true);
        at.stopAnimation();
        from = e.nativeEvent.locationX;
        to(from);
      },
      onPanResponderMove: (_, g) => to(from + g.dx),
      onPanResponderRelease: done,
      onPanResponderTerminate: done,
    });
  }, [at]);

  // The song's own parts, as breaks in the line.
  const cuts = useMemo(() => {
    let bar = 0;
    return (state?.sections ?? []).slice(0, -1).map((x) => part(secondsAt(timeline?.bars ?? null, (bar += x.bars)))).filter((c, i, a) => c > 0.01 && c < 0.99 && c !== a[i - 1]);
  }, [state?.sections, timeline, part]);

  const x = at.interpolate({ inputRange: [0, 1], outputRange: [0, width] });
  const shown = held ?? waiting ?? (state?.position ?? 0) / 1000;
  return (
    <View {...pan.panHandlers} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ minHeight: target.min, justifyContent: "center" }}
      accessible accessibilityRole="adjustable" accessibilityLabel="Place in the song" accessibilityValue={{ text: `${clock(shown)} of ${clock(length)}` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => timeline && seek(barsOn(timeline.bars, length, now(), e.nativeEvent.actionName === "increment" ? 4 : -4))}>
      <View pointerEvents="none" style={{ height: 14, justifyContent: "center" }}>
        <View style={{ height: 3, borderRadius: 1.5, backgroundColor: "#4A4237", overflow: "hidden" }}>
          <Animated.View style={{ width, height: 3, backgroundColor: color.ember, transformOrigin: [0, 1.5, 0], transform: [{ scaleX: at }] }} />
          {cuts.map((c) => <View key={c} style={{ position: "absolute", left: c * width - 1.5, width: 3, height: 3, backgroundColor: color.night }} />)}
        </View>
        {mark != null && length > 0 ? <View style={{ position: "absolute", left: part(mark) * width - 1, width: 2, height: 12, borderRadius: 1, backgroundColor: color.paper }} /> : null}
        <Animated.View style={{ position: "absolute", left: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: color.paper, opacity: length > 0 ? 1 : 0, transform: [{ translateX: x }, { scale: held != null ? 1.5 : 1 }] }} />
      </View>
      <View pointerEvents="none" style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Mono size={13} c={held != null ? color.paper : color.paperDim}>{clock(shown)}</Mono>
        <Mono size={13}>{length > 0 ? clock(length) : ""}</Mono>
      </View>
    </View>
  );
}
