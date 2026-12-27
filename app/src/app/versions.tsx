import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, Text as SvgText, TextPath } from "react-native-svg";

import SaicsPlayer from "../../modules/saics-player";
import { displayName, versionLabel } from "../names";
import { Mono, Narrow, Head, useK, Word } from "../obi";
import { recordSize } from "../scale";
import { usePlayerState } from "../usePlayer";
import { color, font } from "../theme/tokens";
import { pageShown, rings, versionBeside } from "../versionStep";

const PER_RECORD = 6;
const BAND = 34;
const OUTER = 262;
const STRANDS = [-13, -8.5, 8.5, 13]; // the threads either side of a version's name

/** One song, every groove: each ring of the record is a version, a file or a sound made from it. Tap a ring to switch. */
export default function Versions() {
  const router = useRouter();
  const state = usePlayerState();
  const k = useK();
  const insets = useSafeAreaInsets();
  const [turned, setPage] = useState(0);
  const { list: versions, current } = useMemo(() => rings(state?.versions ?? [], state?.sounds, state?.versionIndex ?? 1, state?.speed?.index),
    [state?.versions, state?.sounds, state?.versionIndex, state?.speed?.index]);
  const pages = Math.max(1, Math.ceil(versions.length / PER_RECORD));
  const page = pageShown(turned, versions.length, PER_RECORD); // the song may have changed since
  const shown = versions.slice(page * PER_RECORD, (page + 1) * PER_RECORD);
  const { width, height } = useWindowDimensions();
  const top = insets.top + 150 * k;
  const size = recordSize(k, height, top, insets.bottom);

  // A touch anywhere on the record picks the ring under it.
  function touch(x: number, y: number) {
    const r = Math.hypot(x - size / 2, y - size / 2) * (560 / size);
    const i = Math.floor((OUTER + BAND / 2 - r) / BAND);
    if (i >= 0 && i < shown.length) SaicsPlayer.pickVersion(shown[i].uri);
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.night, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: 24, right: 24, top: insets.top + 16 }}>
        <Mono>{displayName(state?.title ?? "").title}</Mono>
        <Head accessibilityRole="header" accessibilityLabel="One song, every groove" size={40 * k} numberOfLines={1}>One song,</Head>
        <Head importantForAccessibility="no" size={40 * k} numberOfLines={1}>every groove</Head>
      </View>

      <Pressable accessibilityRole="adjustable" accessibilityLabel={`Versions: ${versions.map((v) => versionLabel(v.version)).join(", ")}`}
        accessibilityValue={{ text: `${versionLabel(versions.find((v) => v.uri === current)?.version ?? "")} playing` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          const to = versionBeside(versions, current, e.nativeEvent.actionName === "increment" ? 1 : -1);
          if (to) SaicsPlayer.pickVersion(to);
        }}
        onPress={(e) => touch(e.nativeEvent.locationX, e.nativeEvent.locationY)}
        style={{ position: "absolute", left: (width - size) / 2, top, width: size, height: size }}>
        <Svg width={size} height={size} viewBox="0 0 560 560" pointerEvents="none">
          <Circle cx={280} cy={280} r={278} fill={color.vinyl} />
          <Defs>
            {shown.map((_, i) => {
              const tr = OUTER - i * BAND - 6;
              return <Path key={i} id={`ring${i}`} d={`M${280 - tr} 280 A${tr} ${tr} 0 0 1 ${280 + tr} 280`} />;
            })}
          </Defs>
          {shown.map((v, i) => {
            const r = OUTER - i * BAND;
            if (v.uri === current) return <Circle key={v.uri} cx={280} cy={280} r={r} fill="none" stroke={color.vermilion} strokeWidth={BAND - 4} />;
            return STRANDS.map((off, j) => (
              <Circle key={`${v.uri} ${off}`} cx={280} cy={280} r={r + off} fill="none" stroke={color.paper} strokeOpacity={0.12 + 0.1 * ((i * 3 + j * 2) % 4)} strokeWidth={1.2} />
            ));
          })}
          {shown.map((v, i) => {
            const on = v.uri === current;
            const ink = on ? color.night : color.paper;
            const label = `${versionLabel(v.version)}${on ? ", playing" : ""}`;
            return (
              <SvgText key={v.uri} fontFamily={font.narrowBold} fontSize={17} letterSpacing={1.5} fill={ink} textAnchor="middle">
                <TextPath href={`#ring${i}`} startOffset="50%" textAnchor="middle">{label}</TextPath>
              </SvgText>
            );
          })}
          <Circle cx={280} cy={280} r={62} fill={color.vermilion} />
          <Circle cx={280} cy={280} r={6} fill={color.night} />
        </Svg>
      </Pressable>

      <View style={{ position: "absolute", left: 24, right: 24, bottom: insets.bottom + 12 }}>
        <Narrow>Tap a ring to change. The music never stops.</Narrow>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Word label="Vinyl" on={state?.vinyl} onPress={() => SaicsPlayer.toggleVinyl()} />
          {pages > 1 ? <Word label={`More (${page + 1}/${pages})`} onPress={() => setPage((page + 1) % pages)} /> : null}
          <Word label="Done" on onPress={() => router.back()} />
        </View>
      </View>
    </View>
  );
}
