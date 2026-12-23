import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, useWindowDimensions, Vibration, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import SaicsPlayer from "../../modules/saics-player";
import { MiniRecord, Mono, Narrow, Serif, useK, Word } from "../obi";
import { dialScale } from "../scale";
import { counted } from "../names";
import { useLibrary, usePlayerState } from "../usePlayer";
import { color } from "../theme/tokens";

type Stop = { name: string; line: string; index: number };
/** index -1 is the Forever switch and -2 Shuffle; they ride the rim with the stations. */
const STOPS: Stop[] = [
  { name: "Infinite Ride", line: "Your whole library, one long walk through portals", index: 0 },
  { name: "Vinyl Ride", line: "The same walk, on a turntable", index: 1 },
  { name: "Late Night", line: "Slowed and reverb", index: 2 },
  { name: "Liked", line: "Only the songs you hearted", index: 3 },
  { name: "Jukebox", line: "Pin songs to their turn; bridges flow into them", index: 4 },
  { name: "Artist vs Artist", line: "Two artists, their songs taking turns", index: 5 },
  { name: "Tempo arc", line: "New: calm, a peak, calm again over an hour", index: 6 },
  { name: "More like this", line: "New: songs like the one playing, in key and tempo", index: 7 },
  { name: "Rarely played", line: "New: the songs you have played least on this phone", index: 8 },
  { name: "Shuffle", line: "On: a walk through portals. Off: in order, each song whole", index: -2 },
  { name: "Forever", line: "Stay in this song, and loop it seamlessly", index: -1 },
];
const STEP = 26; // degrees between names on the rim
const ARC_STOP = 6; // Tempo arc: on the rim only with the experiments setting on
const LIKE_STOP = 7; // More like this: the same
const RARE_STOP = 8; // Rarely played: the same
const EXPERIMENT_STOPS = [ARC_STOP, LIKE_STOP, RARE_STOP];

/** A stop's angle on the rim for this rotation, wrapped so that the names go round for ever. */
const wrap = (deg: number, span: number) => ((((deg + span / 2) % span) + span) % span) - span / 2;

/** A slice of light across the record, from the centre to the rim. */
function wedge(c: number, r: number, from: number, to: number): string {
  const at = (d: number) => `${(c + r * Math.cos((d * Math.PI) / 180)).toFixed(1)} ${(c + r * Math.sin((d * Math.PI) / 180)).toFixed(1)}`;
  return `M${c} ${c} L${at(from)} A${r} ${r} 0 0 1 ${at(to)} Z`;
}

/** Stations as a disc: spin it to bring a station to the pointer, tap the name to play. */
export default function Stations({ onOpenHelmet }: { onOpenHelmet: () => void }) {
  const router = useRouter();
  const state = usePlayerState();
  const { tracks, groups } = useLibrary();
  const hasFolder = !!SaicsPlayer.getFolder();
  const k = useK();
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const CY = Math.round(H * 0.51);
  const dk = dialScale(CY, k, insets.top + 18 + 84 * k); // the heading and the line under it
  const CX = -120 * dk;
  const R = 300 * dk;

  const stationIndex = state?.stationIndex ?? 0;
  const stops = useMemo(() => STOPS.filter((x) => !EXPERIMENT_STOPS.includes(x.index) || !!state?.experiments || stationIndex === x.index), [state?.experiments, stationIndex]); // kept while it plays
  const SPAN = STEP * stops.length;
  const pos = Math.max(0, stops.findIndex((x) => x.index === stationIndex)); // where the station sits on the rim (stops can be hidden)
  const rotation = useRef(new Animated.Value(-pos * STEP)).current;
  const [deg, setDeg] = useState(-pos * STEP);
  const at = useRef(deg);
  const dragging = useRef(false);
  const lastTick = useRef(Math.round(deg / STEP));

  useEffect(() => {
    const id = rotation.addListener(({ value }) => {
      at.current = value;
      setDeg(value);
    });
    return () => rotation.removeListener(id);
  }, [rotation]);

  // The helmet's triple press turns the dial too.
  useEffect(() => {
    if (dragging.current) return;
    const nearest = Math.round((at.current + pos * STEP) / SPAN) * SPAN - pos * STEP;
    Animated.spring(rotation, { toValue: nearest, useNativeDriver: false, friction: 8 }).start();
  }, [pos, rotation, SPAN]);

  const start = useRef({ angle: 0, deg: 0 });
  const angleOf = (x: number, y: number) => (Math.atan2(y - CY, x - CX) * 180) / Math.PI;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      rotation.stopAnimation();
      dragging.current = true;
      start.current = { angle: angleOf(e.nativeEvent.pageX, e.nativeEvent.pageY), deg: at.current };
    },
    onPanResponderMove: (e) => {
      const next = start.current.deg + angleOf(e.nativeEvent.pageX, e.nativeEvent.pageY) - start.current.angle;
      rotation.setValue(next);
      const tick = Math.round(next / STEP);
      if (tick !== lastTick.current) {
        lastTick.current = tick;
        Vibration.vibrate(8);
      }
    },
    onPanResponderRelease: () => {
      dragging.current = false;
      Animated.spring(rotation, { toValue: Math.round(at.current / STEP) * STEP, useNativeDriver: false, friction: 7, tension: 60 }).start();
    },
    onPanResponderTerminate: () => {
      dragging.current = false;
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [CX, CY]);

  const grooves = useMemo(() => Array.from({ length: 14 }, (_, i) => 124 + i * 13), []);
  const D = 2 * (R + 24 * dk);
  const ticks = useMemo(() => {
    let d = "";
    const C = D / 2;
    for (let t = 0; t < 360; t += 2) {
      const a = (t * Math.PI) / 180;
      const len = t % 10 === 0 ? 14 * dk : 6 * dk;
      d += `M${(C + (R + 6 * dk) * Math.cos(a)).toFixed(1)} ${(C + (R + 6 * dk) * Math.sin(a)).toFixed(1)}L${(C + (R + 6 * dk + len) * Math.cos(a)).toFixed(1)} ${(C + (R + 6 * dk + len) * Math.sin(a)).toFixed(1)}`;
    }
    return d;
  }, [D, R, dk]);
  const spin = rotation.interpolate({ inputRange: [0, 360], outputRange: ["0deg", "360deg"] });

  function choose(stop: Stop) {
    if (stop.index === -1) {
      SaicsPlayer.toggleForever();
    } else if (stop.index === -2) {
      SaicsPlayer.toggleShuffle().catch(() => {});
    } else if (stop.index === 5 && !(stop.index === stationIndex && state?.title)) {
      router.push("/versus"); // the picker has its own Play
    } else if (stop.index === stationIndex && state?.title) {
      router.push(stop.index === 4 ? "/plan" : "/now-playing");
    } else if (stop.index === LIKE_STOP) {
      SaicsPlayer.startLike().then((ok) => ok && router.push("/now-playing")).catch(() => {});
    } else if (stop.index === ARC_STOP) {
      SaicsPlayer.startArc(60).then((ok) => ok && router.push("/now-playing")).catch(() => {});
    } else if (stop.index === 4) {
      router.push("/plan"); // the Plan screen has its own "Go in blind"
    } else {
      SaicsPlayer.startStation(stop.index).catch(() => {});
      router.push("/now-playing");
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.night, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: CX - D / 2, top: CY - D / 2, width: D, height: D }} {...pan.panHandlers}>
        <Animated.View style={{ transform: [{ rotate: spin }] }}>
          <Svg width={D} height={D}>
            <Circle cx={D / 2} cy={D / 2} r={R} fill={color.vinyl} />
            {grooves.map((r) => <Circle key={r} cx={D / 2} cy={D / 2} r={r * dk} fill="none" stroke={color.groove} />)}
            <Path d={ticks} stroke="#6E6556" strokeWidth={1.5} />
            <Path d={wedge(D / 2, R, -70, -30)} fill={color.paper} opacity={0.05} />
            <Path d={wedge(D / 2, R, 110, 150)} fill={color.paper} opacity={0.05} />
            <Circle cx={D / 2} cy={D / 2} r={108 * dk} fill={color.vermilion} />
          </Svg>
        </Animated.View>
      </View>
      <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Path d={`M${60 * dk} ${CY} L${178 * dk} ${CY}`} stroke={color.vermilion} strokeWidth={4} strokeLinecap="round" />
      </Svg>

      <View style={{ position: "absolute", left: 24, right: 24, top: insets.top + 18 }}>
        <Serif accessibilityRole="header" size={44 * k}>Tune in</Serif>
        <Mono style={{ marginTop: 4 }}>
          {hasFolder ? `${counted(groups.length, "SONG")} · ${counted(tracks.length, "VERSION")}` : "NO MUSIC FOLDER YET"}
        </Mono>
        {!hasFolder ? <Word label="Choose your music folder" size={19} on onPress={onOpenHelmet} /> : null}
      </View>

      {stops.map((stop, i) => {
        const angle = wrap(i * STEP + deg, SPAN);
        const closeness = Math.max(0, 1 - Math.abs(angle) / (STEP / 2));
        const ends = Math.max(0, Math.min(1, (SPAN / 2 - Math.abs(angle)) / 12));
        const a = (angle * Math.PI) / 180;
        const x = Math.round(CX + (R + 30 * dk) * Math.cos(a));
        const y = Math.round(CY + (R + 30 * dk) * Math.sin(a));
        const tuned = closeness > 0.5;
        // fade a name out before it reaches the title, the mini player or the screen's edge
        const clear = (d: number) => Math.max(0, Math.min(1, d / (36 * k)));
        const fade = Math.min(ends, clear(y - (insets.top + 130 * k)), clear(H - insets.bottom - 120 * k - y), clear(x - 16));
        const lit = stop.index === -1 ? !!state?.forever : stop.index === -2 ? state?.shuffle !== false : tuned;
        return (
          <Pressable key={stop.name} pointerEvents={fade < 0.3 ? "none" : "auto"} accessibilityElementsHidden={fade < 0.3} importantForAccessibility={fade < 0.3 ? "no-hide-descendants" : "auto"} accessibilityRole="button" accessibilityState={{ selected: lit }} onPress={() => (tuned ? choose(stop) : Animated.spring(rotation, { toValue: at.current - angle, useNativeDriver: false, friction: 8 }).start())}
            style={[s.stop, { left: x, top: y - 24 - (tuned ? 20 : 0), width: Math.max(0, W - x - 12), opacity: fade }]}>
            <Serif size={(22 + 12 * closeness) * k} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} c={lit ? color.vermilion : color.paper}>{stop.name}</Serif>
            {tuned ? <Narrow size={15} numberOfLines={2}>{stop.line}</Narrow> : null}
          </Pressable>
        );
      })}

      <View style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 14 }}>
        <MiniRecord state={state} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stop: { position: "absolute", minHeight: 48, justifyContent: "center" },
});
