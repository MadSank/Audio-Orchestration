import { useRouter } from "expo-router";
import { memo, useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View, type PressableProps, type StyleProp, type TextProps, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import SaicsPlayer, { type PlayerState } from "../modules/saics-player";
import { fitTitle, leading } from "./fit";
import { displayName } from "./names";
import { scaleFor } from "./scale";
import { color, font, target } from "./theme/tokens";

/** What the layouts are scaled by on this screen (src/scale.ts). */
export function useK(): number {
  const { width, height } = useWindowDimensions();
  return scaleFor(width, height);
}

/**
 * How far the phone's "Font size" setting enlarges titles, buttons and data. They sit in fixed drawings
 * (the dial, the button map) and are large already; reading text (Narrow) follows the setting in full.
 */
const MAX_GROWTH = 1.3;

/**
 * Headings, names and buttons: Archivo, wide when it's large. The tails of g, p and y need the room
 * under the line, and React Native forgets `overflow: visible` once a text changes (seen on 0.88,
 * Android 17), so a text with a line limit gets a line that holds them, the extra taken back by the margins.
 */
export function Head({ size = 22, c = color.paper, style, ...p }: TextProps & { size?: number; c?: string }) {
  const large = size >= 28;
  const line = p.numberOfLines ? { lineHeight: size * 1.3, marginVertical: size * -0.08 } : { lineHeight: size * 1.1, overflow: "visible" as const };
  return <Text maxFontSizeMultiplier={MAX_GROWTH} {...p} style={[{ fontFamily: large ? font.head : font.text, fontSize: size, color: c, letterSpacing: large ? size * -0.025 : 0 }, line, style]} />;
}

/** A song's title like a poster: every line fills the width, wide letters or narrow ones (src/fit.ts). */
export function BigTitle({ title, width, most, room, c = color.paper }: { title: string; width: number; most: number; room?: number; c?: string }) {
  const lines = useMemo(() => fitTitle(title, width, most, room), [title, width, most, room]);
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={title}>
      {lines.map((l, i) => (
        <Text key={i} numberOfLines={1} allowFontScaling={false} adjustsFontSizeToFit minimumFontScale={0.5}
          style={{ width, fontFamily: l.face, fontSize: l.size, lineHeight: l.size * leading(l.text), marginBottom: l.size * -0.08, color: c, includeFontPadding: false }}>{l.text}</Text>
      ))}
    </View>
  );
}

export function Narrow({ size = 17, c = color.paperDim, bold, style, ...p }: TextProps & { size?: number; c?: string; bold?: boolean }) {
  return <Text {...p} style={[{ fontFamily: bold ? font.narrowBold : font.narrow, fontSize: size, color: c }, style]} />;
}

/** Readings: counts, times, tempo and key. The figures keep one width, so they don't shuffle as they change. */
export function Mono({ size = 14, c = color.paperDim, style, ...p }: TextProps & { size?: number; c?: string }) {
  return <Text numberOfLines={1} maxFontSizeMultiplier={MAX_GROWTH} {...p} style={[{ fontFamily: font.text, fontSize: size, color: c, fontVariant: ["tabular-nums"] }, style]} />;
}

/** The only kind of button text: a word you tap, lit when it's on. `quiet`: dim until then. */
export function Word({ label, on, quiet, size = 19, style, ...p }: PressableProps & { label: string; on?: boolean; quiet?: boolean; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} {...p}
      style={({ pressed }) => [{ minHeight: target.min, justifyContent: "center", opacity: pressed ? 0.6 : 1 }, style]}>
      <Head size={size} c={on ? color.ember : quiet ? color.paperDim : color.paper} numberOfLines={1}>{label}</Head>
    </Pressable>
  );
}

/** The record's label takes the key's colour in the crate and portals, never on Now Playing. */
export function keyColor(camelot: string | undefined): string {
  const n = parseInt(camelot ?? "", 10);
  if (!n) return color.unread;
  const major = camelot!.endsWith("B");
  return `hsl(${(n * 30 + 330) % 360}, ${major ? 85 : 68}%, ${major ? 62 : 54}%)`;
}

/** The strands of a small record: how far out, how bright. */
const STRANDS: [number, number][] = [[50, 0.26], [46, 0.14], [42.5, 0.34], [38.5, 0.18], [35, 0.42], [31, 0.2], [27, 0.3]];

/** A small still record in the same strands as the big one (Unwound): the crate, the mini player, and
 *  wherever the phone can't draw the big one. */
export const Record = memo(function Record({ size, label = color.vermilion }: { size: number; label?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 104 104">
      <Circle cx={52} cy={52} r={51.5} fill={color.vinyl} />
      {STRANDS.map(([r, light]) => <Circle key={r} cx={52} cy={52} r={r} fill="none" stroke={color.paper} strokeOpacity={light * 0.55} strokeWidth={0.7} />)}
      {STRANDS.map(([r, light]) => ( // where the light catches it
        <Path key={r} d={`${arc(r, -78, -44)}${arc(r, 104, 134)}`} fill="none" stroke={color.paper} strokeOpacity={light * 1.9} strokeWidth={0.8} strokeLinecap="round" />
      ))}
      <Circle cx={52} cy={52} r={18} fill={label} />
      <Circle cx={52} cy={52} r={1.8} fill={color.night} />
    </Svg>
  );
});

function arc(r: number, from: number, to: number): string {
  const at = (d: number) => `${(52 + r * Math.cos((d * Math.PI) / 180)).toFixed(1)} ${(52 + r * Math.sin((d * Math.PI) / 180)).toFixed(1)}`;
  return `M${at(from)}A${r} ${r} 0 0 1 ${at(to)}`;
}

/** Degrees that advance while playing and hold while paused, for one turn every five seconds. */
export function useSpin(playing: boolean): Animated.Value {
  const spin = useRef(new Animated.Value(0)).current;
  const at = useRef(0);
  useEffect(() => {
    const id = spin.addListener(({ value }) => { at.current = value; });
    return () => spin.removeListener(id);
  }, [spin]);
  useEffect(() => {
    if (!playing) {
      spin.stopAnimation();
      return;
    }
    let live = true;
    const turn = () => {
      if (!live) return;
      const from = at.current % 360;
      spin.setValue(from);
      Animated.timing(spin, { toValue: 360, duration: ((360 - from) / 360) * 5000, easing: Easing.linear, useNativeDriver: true })
        .start(({ finished }) => {
          if (finished) {
            at.current = 0;
            turn();
          }
        });
    };
    turn();
    return () => {
      live = false;
      spin.stopAnimation();
    };
  }, [playing, spin]);
  return spin;
}

const Icon = ({ d, size, c }: { d: string; size: number; c: string }) => (
  <Svg width={size} height={size} viewBox="0 0 26 26"><Path d={d} fill={c} stroke={c} strokeWidth={1} /></Svg>
);
const PAUSE = "M6 4h5v18H6zM15 4h5v18h-5z";
const PLAY = "M7 3.5l15 9.5-15 9.5z";
const PREV = "M3 4h4v18H3zM23 4L9 13l14 9z";
const NEXT = "M19 4h4v18h-4zM3 4l14 9-14 9z";

export function PlayButton({ state, size = 76 }: { state: PlayerState | null; size?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={state?.isPlaying ? "Pause" : "Play"} onPress={() => SaicsPlayer.togglePlay()}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: color.paper, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
      <Icon d={state?.isPlaying ? PAUSE : PLAY} size={size * 0.36} c={color.night} />
    </Pressable>
  );
}

export function SkipButton({ dir, onPress, label, size = 56 }: { dir: "prev" | "next"; onPress: () => void; label: string; size?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ width: size, height: size, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
      <Icon d={dir === "prev" ? PREV : NEXT} size={26} c={color.paper} />
    </Pressable>
  );
}

/** What's playing, as a small record and its title. Tap for Now Playing. */
export function MiniRecord({ state }: { state: PlayerState | null }) {
  const router = useRouter();
  if (!state?.title) return null;
  const portal = state.nextPortal;
  return (
    <View style={s.mini}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${displayName(state.title).title}. Open Now Playing`} onPress={() => router.push("/now-playing")} style={s.miniOpen}>
        <Record size={58} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Head size={19} numberOfLines={1}>{displayName(state.title).title}</Head>
          <Mono>{portal ? `Portal in ${portal.inBars} ${portal.inBars === 1 ? "bar" : "bars"}` : state.forever ? "Forever" : state.station}</Mono>
        </View>
      </Pressable>
      <PlayButton state={state} size={56} />
    </View>
  );
}

const s = StyleSheet.create({
  mini: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 24 },
  miniOpen: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 14 },
});
