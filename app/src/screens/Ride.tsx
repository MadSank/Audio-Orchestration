import { Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import SaicsPlayer from "../../modules/saics-player";
import { displayName } from "../names";
import { Narrow, Serif, useK, Word } from "../obi";
import { Unwound } from "../Unwound";
import { usePlayerState } from "../usePlayer";
import { color } from "../theme/tokens";

/** The last page: pure black, and the whole record is the pause button. Swipe back to leave. */
export default function Ride({ showing }: { showing: boolean }) {
  const state = usePlayerState();
  const k = useK();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const name = displayName(state?.title ?? "");
  const portal = state?.nextPortal;
  const R = Math.min(W * 0.46, H * 0.27);
  const y = H * 0.56;
  const B = R * 0.72; // the button in the middle, over the label

  return (
    <View style={{ flex: 1, backgroundColor: color.ride, overflow: "hidden" }}>
      <Unwound showing={showing} black dial={[W / 2, y, R]} title={name.title} />
      <Pressable accessibilityRole="button" accessibilityLabel={state?.isPlaying ? "Pause" : "Play"} onPress={() => SaicsPlayer.togglePlay()}
        style={{ position: "absolute", left: W / 2 - R, top: y - R, width: 2 * R, height: 2 * R, alignItems: "center", justifyContent: "center" }}>
        <Svg width={B} height={B} viewBox="0 0 100 100">
          <Circle cx={50} cy={50} r={50} fill={color.paper} />
          <Path d={state?.isPlaying ? "M34 27h12v46H34zM54 27h12v46H54z" : "M38 25l36 25-36 25z"} fill={color.ride} />
        </Svg>
      </Pressable>

      <View pointerEvents="none" style={{ position: "absolute", left: 24 * k, right: 24 * k, top: insets.top + 24 * k }}>
        <Serif size={40 * k} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>{name.title || "Nothing playing"}</Serif>
        <Narrow size={22} bold c={color.paper} style={{ marginTop: 10 }} numberOfLines={2}>
          {portal ? `Portal in ${portal.inBars} ${portal.inBars === 1 ? "bar" : "bars"}` : state?.forever ? "Forever" : state?.station ?? ""}
        </Narrow>
      </View>

      <View style={{ position: "absolute", left: 24 * k, right: 24 * k, bottom: insets.bottom + 16, alignItems: "flex-end" }}>
        <Word label="Next" size={34} onPress={() => SaicsPlayer.simulatePress("NEXT")} style={{ minHeight: 72, minWidth: 110, alignItems: "flex-end" }} />
      </View>
    </View>
  );
}
