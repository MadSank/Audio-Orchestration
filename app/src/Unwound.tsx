import { requireNativeView } from "expo";
import { useState, type ComponentType } from "react";
import { Animated, StyleSheet, View, type ViewProps } from "react-native";

import { usePlayerState } from "./usePlayer";
import { Record, useK, useSpin } from "./obi";

type NativeProps = ViewProps & {
  showing?: boolean;
  touch?: boolean;
  dial?: [number, number, number] | null;
  turn?: number | null;
  rise?: number;
  black?: boolean;
  title?: string;
  line?: string;
  words?: boolean;
  onFail?: () => void;
};
const Native: ComponentType<NativeProps> = requireNativeView("SaicsPlayer");
let broken = false; // this phone can't draw it: the plain record everywhere, until the app restarts

/**
 * The record that comes apart into the song (UnwoundStage.kt). One record for the whole app: each
 * screen is a window onto it, and only a `showing` one is drawn. With `dial` it's a record seen from
 * above at [x, y, radius]; without, it unwinds as the song plays. Where OpenGL ES 3 is missing, a
 * plain record turns instead. Nothing here is needed to use the app: TalkBack skips it.
 */
export function Unwound({ showing = true, touch, dial, turn, rise, black, title, line, words }: Omit<NativeProps, "onFail" | keyof ViewProps>) {
  const [failed, setFailed] = useState(broken);
  if (failed) return <Plain dial={dial} turn={turn} />;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={touch ? "auto" : "none"} importantForAccessibility="no-hide-descendants">
      <Native style={StyleSheet.absoluteFill} showing={showing} touch={!!touch} dial={dial ?? null} turn={turn ?? null} rise={rise} black={!!black} title={title ?? ""} line={line ?? ""} words={!!words}
        onFail={() => { broken = true; setFailed(true); }} />
    </View>
  );
}

function Plain({ dial, turn }: Pick<NativeProps, "dial" | "turn">) {
  const state = usePlayerState();
  const k = useK();
  const spin = useSpin(!!state?.isPlaying);
  const [x, y, r] = dial ?? [195 * k, 300 * k, 165 * k];
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{ position: "absolute", left: x - r, top: y - r }}>
      <Animated.View style={{ transform: [{ rotate: turn != null ? `${turn}deg` : spin.interpolate({ inputRange: [0, 360], outputRange: ["0deg", "360deg"] }) }] }}>
        <Record size={2 * r} />
      </Animated.View>
    </View>
  );
}
