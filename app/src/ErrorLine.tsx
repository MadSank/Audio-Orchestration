import { useEffect, useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Mono, Narrow } from "./obi";
import { color } from "./theme/tokens";
import { usePlayerState } from "./usePlayer";

/** How long a spoken error stays on screen (ms) unless tapped away. */
export const ERROR_SHOW_MS = 12000;

/** Whether an error recorded at [at] should still show at [now], given the last one dismissed. */
export function errorVisible(error: { text: string; at: number } | null | undefined, now: number, dismissedAt: number): boolean {
  return !!error && error.at > dismissedAt && now - error.at < ERROR_SHOW_MS;
}

/** Every error the player speaks also shows here, over any screen; tap to dismiss. */
export function ErrorLine() {
  const state = usePlayerState();
  const insets = useSafeAreaInsets();
  const [dismissed, setDismissed] = useState(0);
  const [now, setNow] = useState(Date.now());
  const error = state?.error;
  useEffect(() => {
    if (!error) return;
    setNow(Date.now());
    const t = setTimeout(() => setNow(Date.now()), ERROR_SHOW_MS);
    return () => clearTimeout(t);
  }, [error?.at]);
  if (!error || !errorVisible(error, now, dismissed)) return null;
  return (
    <Pressable accessibilityRole="alert" onPress={() => setDismissed(error.at)} style={[s.line, { top: insets.top + 6 }]}>
      <Mono c={color.vermilion}>SOMETHING WENT WRONG · TAP TO HIDE</Mono>
      <Narrow c={color.paper} numberOfLines={3}>{error.text}</Narrow>
    </Pressable>
  );
}

const s = StyleSheet.create({
  line: { position: "absolute", left: 16, right: 16, padding: 12, backgroundColor: color.vinyl, borderLeftWidth: 3, borderLeftColor: color.vermilion },
});
