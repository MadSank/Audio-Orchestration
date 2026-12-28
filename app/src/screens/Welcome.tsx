import { useIsFocused, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { PermissionsAndroid, Platform, ScrollView, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import SaicsPlayer from "../../modules/saics-player";
import { Mono, Narrow, Head, useK, Word } from "../obi";
import { Unwound } from "../Unwound";
import { libraryChanged } from "../usePlayer";
import { color } from "../theme/tokens";

/**
 * First run: what SAICS does with the phone, said before anything is asked. The permissions are
 * requested only when the owner taps, and the app works if they say no (the folder picker needs
 * no permission; the media permission only adds songs from Download).
 */
export default function Welcome({ onDone }: { onDone: () => void }) {
  const k = useK();
  const focused = useIsFocused();
  const { width, height } = useWindowDimensions();
  const router = useRouter();
  const [note, setNote] = useState(() => (SaicsPlayer.getFolder() ? "No songs in the folder you chose. Pick the one your music is in." : ""));
  const [online, setOnline] = useState(false);
  const asked = useRef(false);

  async function toggleOnline() {
    const s = await SaicsPlayer.setSettings({ online: !online }).catch(() => null);
    if (s) setOnline(s.online);
  }

  async function start() {
    if (Platform.OS === "android" && Platform.Version >= 33 && !asked.current) {
      asked.current = true; // a second try at the folder doesn't ask again
      await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO,
      ]).catch(() => null);
    }
    const uri = await SaicsPlayer.pickFolder().catch(() => null);
    if (!uri) return setNote("No folder chosen. Pick the folder your music is in.");
    setNote("Reading the folder…");
    const songs = await SaicsPlayer.scanLibrary().catch(() => null);
    if (!songs) return setNote("That folder couldn't be read. Choose it again, or pick another one.");
    if (!songs.length) return setNote("No songs in that folder. Pick the folder your music is in.");
    SaicsPlayer.refreshAnalysis();
    libraryChanged();
    onDone();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night }} edges={["top", "bottom"]}>
      <Unwound showing={focused} dial={[width * 0.94, height * 0.1, width * 0.52]} />
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: Math.max(24, height * 0.2), gap: 16 }}>
        <Head accessibilityRole="header" size={38 * k}>Your music,{"\n"}without an end</Head>
        <Narrow>
          SAICS listens to each of your songs once, on this phone, and then plays them as endless loops and seamless mixes. Nothing is
          uploaded, and your files are never changed.
        </Narrow>
        <View style={{ gap: 6 }}>
          <Mono>What it will ask for</Mono>
          <Narrow c={color.paper}>Your music folder: you choose it, and SAICS only reads it.</Narrow>
          <Narrow c={color.paper}>Notifications: for the playback card, so your headset or helmet buttons keep working with the screen off.</Narrow>
          <Narrow c={color.paper}>Music and audio: to also find songs you download. You can say no.</Narrow>
        </View>
        <View style={{ gap: 6 }}>
          <Mono>If you like</Mono>
          <Word label={online ? "Find lyrics online: on" : "Find lyrics online: off"} on={online} onPress={toggleOnline} />
          <Narrow c={color.paper}>For the songs you play, their title and artist are sent to LRCLIB, nothing else.</Narrow>
        </View>
        <View style={{ gap: 6 }}>
          <Mono>With a headset or helmet</Mono>
          <Narrow c={color.paper}>Three buttons do everything. Once you're in, swipe left twice and tap "Learn the buttons".</Narrow>
        </View>
        <Word label="Choose music folder" on onPress={start} />
        <Word label="Privacy" onPress={() => router.push("/privacy")} />
        {note ? <Narrow c={color.ember} accessibilityLiveRegion="polite">{note}</Narrow> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
