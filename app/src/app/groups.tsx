import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, BackHandler, FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import SaicsPlayer, { type Track } from "../../modules/saics-player";
import { songMatches } from "../crate";
import { counted, displayName, versionLabel } from "../names";
import { Mono, Narrow, Head, useK, Word } from "../obi";
import { libraryChanged, type SongGroup, useLibrary } from "../usePlayer";
import { color, font } from "../theme/tokens";

/**
 * Song groups review: every group expands to its versions, with Merge and Split and a per-version
 * "not loopable" switch. Changes apply at once and are written to .saics/groups_overrides.csv and
 * forever_overrides.csv (hard rule 3).
 */
export default function Groups() {
  const router = useRouter();
  const k = useK();
  const { groups, tracks } = useLibrary();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [merging, setMerging] = useState<SongGroup | null>(null);
  const canWrite = SaicsPlayer.canWriteOverrides();

  const shown = useMemo(() => {
    const list = merging ? groups.filter((g) => g.id !== merging.id) : groups;
    return list.filter((g) => songMatches(g, q)).sort((a, b) => b.versions.length - a.versions.length || a.name.localeCompare(b.name));
  }, [groups, q, merging]);

  // The phone's Back stops the merge, not the whole screen.
  useEffect(() => {
    if (!merging) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setMerging(null);
      return true;
    });
    return () => sub.remove();
  }, [merging]);

  function saved(ok: boolean) {
    if (!ok) Alert.alert("Couldn't save", "SAICS couldn't write to the music folder. On the Under your thumb page, tap Change folder and pick it again.");
    libraryChanged(); // the Crate, Stations and this screen all fetch the library again
  }
  function merge(into: SongGroup) {
    const from = merging;
    if (!from) return;
    Alert.alert("Merge these songs?", `“${displayName(from.name).title}” (${from.versions.length}) joins “${displayName(into.name).title}”.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Merge", onPress: () => { setMerging(null); setQ(""); setOpen(into.id); SaicsPlayer.mergeGroups(from.id, into.id).then(saved); } },
    ]);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night }} edges={["top", "bottom"]}>
      <View style={{ paddingHorizontal: 24, paddingTop: 14 }}>
        <View style={s.head}>
          <Head accessibilityRole="header" size={44 * k}>Groups</Head>
          <Word label={merging ? "Cancel" : "Done"} size={18} on onPress={() => (merging ? setMerging(null) : router.back())} />
        </View>
        <Narrow size={15}>
          {merging ? `Pick the song that “${displayName(merging.name).title}” belongs to.` : `Versions of one song live together. ${counted(groups.length, "song")}, ${counted(tracks.length, "version")}; no audio is touched.`}
        </Narrow>
        {!canWrite ? <Mono c={color.ember} numberOfLines={2} style={{ marginTop: 4 }}>Read-only folder: tap Change folder on the Under your thumb page to save changes.</Mono> : null}
        <TextInput maxFontSizeMultiplier={1.4} value={q} onChangeText={setQ} placeholder="Find a song" placeholderTextColor={color.paperDim} style={s.input} accessibilityLabel="Find a song" />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(g) => g.id}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 20 }}
        initialNumToRender={14}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={q.trim() ? <Narrow>{`Nothing here for “${q.trim()}”.`}</Narrow> : undefined}
        renderItem={({ item }) => (
          <Group group={item} open={open === item.id} merging={!!merging}
            onPress={() => (merging ? merge(item) : setOpen(open === item.id ? null : item.id))}
            onMerge={() => { setOpen(null); setQ(""); setMerging(item); }}
            onSplit={(t) => SaicsPlayer.splitTrack(t.uri).then(saved)}
            onLoopable={(t, v) => SaicsPlayer.setNotLoopable(t.uri, v).then(saved)} />
        )}
      />
    </SafeAreaView>
  );
}

function Group({ group, open, merging, onPress, onMerge, onSplit, onLoopable }: {
  group: SongGroup; open: boolean; merging: boolean; onPress: () => void; onMerge: () => void;
  onSplit: (t: Track) => void; onLoopable: (t: Track, notLoopable: boolean) => void;
}) {
  const n = group.versions.length;
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
        <Head size={19} numberOfLines={1} style={{ flex: 1 }} c={open ? color.ember : color.paper}>{displayName(group.name).title}</Head>
        <Mono>{n}</Mono>
      </Pressable>
      {open ? (
        <View style={{ paddingLeft: 16, paddingBottom: 10 }}>
          {group.versions.map((t) => (
            <View key={t.uri} style={{ paddingVertical: 4 }}>
              <Head size={17} numberOfLines={1}>{versionLabel(t.version)}</Head>
              <Mono numberOfLines={1}>{t.file || t.title}</Mono>
              <View style={s.row}>
                <Word label="Don't loop" size={16} on={t.notLoopable} onPress={() => onLoopable(t, !t.notLoopable)} />
                {n > 1 ? <Word label="Split off" size={16} onPress={() => onSplit(t)} /> : null}
              </View>
            </View>
          ))}
          <Word label="Merge into another song" size={16} onPress={onMerge} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  input: { minHeight: 48, paddingVertical: 0, paddingHorizontal: 0, color: color.paper, fontFamily: font.narrow, fontSize: 17 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 48 },
});
