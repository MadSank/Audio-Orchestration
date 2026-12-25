import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import SaicsPlayer, { type RideRow } from "../../modules/saics-player";
import { displayName } from "../names";
import { Mono, Narrow, Head, useK, Word } from "../obi";
import { clock, songsAndJumps, stoppedEarlier } from "../rides";
import { color } from "../theme/tokens";

/** What was heard since the last long break, with a way to stop a jump that sounded wrong. */
export default function LastRide() {
  const router = useRouter();
  const k = useK();
  const [rows, setRows] = useState<RideRow[] | null>(null);
  const [earlier, setEarlier] = useState<RideRow[]>([]); // stays put when allowed again, for a slip of the thumb

  useEffect(() => {
    Promise.all([SaicsPlayer.getRide(), SaicsPlayer.getStopped()])
      .then(([ride, stopped]) => {
        setRows(ride);
        setEarlier(stoppedEarlier(ride, stopped));
      })
      .catch(() => setRows([]));
  }, []);

  async function stop(r: RideRow) {
    await SaicsPlayer.stopJump(r.uri, r.from, r.to, !r.stopped);
    setEarlier((l) => l.map((x) => (x === r ? { ...x, stopped: !r.stopped } : x)));
    setRows(await SaicsPlayer.getRide()); // the same jump taken twice changes in both places
  }

  async function clear() {
    await SaicsPlayer.clearRide();
    setRows([]);
    setEarlier(await SaicsPlayer.getStopped());
  }

  const jump = (r: RideRow) => (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <Mono c={r.stopped ? color.paperDim : color.paper}>{clock(r.from)} → {clock(r.to)}</Mono>
      <Word label={r.stopped ? "Stopped" : "Never again"} size={17} on={r.stopped} onPress={() => stop(r)}
        accessibilityLabel={`Jump from ${clock(r.from)} to ${clock(r.to)}: ${r.stopped ? "stopped, allow it again" : "never again"}`} />
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 24, paddingTop: 14, paddingBottom: 10 }}>
        <Head accessibilityRole="header" size={44 * k}>Last{"\n"}ride</Head>
        {rows?.length ? <Mono numberOfLines={2} style={{ marginTop: 6 }}>{songsAndJumps(rows)}</Mono> : null}
      </View>
      <FlatList
        data={rows ?? []}
        keyExtractor={(r, i) => `${r.at}-${i}`}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 12 }}
        ListEmptyComponent={rows ? <Narrow>Nothing yet. Play something, and it shows up here.</Narrow> : undefined}
        renderItem={({ item: r }) => {
          if (r.kind === "song") return <Head size={20} numberOfLines={2} style={{ marginTop: 16 }}>{displayName(r.title).title}</Head>;
          if (r.kind === "mix") return <Narrow size={15} style={{ marginTop: 16, marginBottom: -12 }}>Mixed on the beat into</Narrow>;
          return jump(r);
        }}
        ListFooterComponent={earlier.length ? (
          <View style={{ marginTop: 32 }}>
            <Mono>STOPPED EARLIER · TAP TO ALLOW AGAIN</Mono>
            {earlier.map((r, i) => (
              <View key={i} style={{ marginTop: 10 }}>
                <Head size={18} numberOfLines={1}>{displayName(r.title).title}</Head>
                {jump(r)}
              </View>
            ))}
          </View>
        ) : undefined}
      />
      <View style={{ paddingHorizontal: 24, flexDirection: "row", justifyContent: "space-between" }}>
        <Word label="Done" on onPress={() => router.back()} />
        {rows?.length ? <Word label="Clear" onPress={clear} accessibilityLabel="Clear this list" /> : null}
      </View>
    </SafeAreaView>
  );
}
