import { useRouter } from "expo-router";
import { useState } from "react";
import { PermissionsAndroid, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import SaicsPlayer from "../../modules/saics-player";
import { Mono, Narrow, Serif, useK, Word } from "../obi";
import { libraryChanged } from "../usePlayer";
import { color } from "../theme/tokens";

/**
 * First run: what SAICS does with the phone, said before anything is asked. The permissions are
 * requested only when the owner taps, and the app works if they say no (the folder picker needs
 * no permission; the media permission only adds songs from Download).
 */
export default function Welcome({ onDone }: { onDone: () => void }) {
  const k = useK();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [online, setOnline] = useState(false);

  async function toggleOnline() {
    const s = await SaicsPlayer.setSettings({ online: !online }).catch(() => null);
    if (s) setOnline(s.online);
  }

  async function start() {
    if (Platform.OS === "android" && Platform.Version >= 33) {
      await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO,
      ]).catch(() => null);
    }
    const uri = await SaicsPlayer.pickFolder().catch(() => null);
    if (!uri) return setNote("No folder chosen. Pick the folder your music is in.");
    setNote("Reading the folder…");
    await SaicsPlayer.scanLibrary().catch(() => null);
    SaicsPlayer.refreshAnalysis();
    libraryChanged();
    onDone();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night }} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
        <Serif size={44 * k}>Your music,{"\n"}without an end</Serif>
        <Narrow>
          SAICS listens to each of your songs once, on this phone, and then plays them as endless loops and seamless mixes. Nothing is
          uploaded, and your files are never changed.
        </Narrow>
        <View style={{ gap: 6 }}>
          <Mono>WHAT IT WILL ASK FOR</Mono>
          <Narrow c={color.paper}>Your music folder: you choose it, and SAICS only reads it.</Narrow>
          <Narrow c={color.paper}>Notifications: for the playback card, so your headset or helmet buttons keep working with the screen off.</Narrow>
          <Narrow c={color.paper}>Music and audio: to also find songs you download. You can say no.</Narrow>
        </View>
        <View style={{ gap: 6 }}>
          <Mono>IF YOU LIKE</Mono>
          <Word label={online ? "Lyrics and covers online: on" : "Lyrics and covers online: off"} on={online} onPress={toggleOnline} />
          <Narrow c={color.paper}>For the songs you play, their title and artist are sent to LRCLIB and iTunes, nothing else.</Narrow>
        </View>
        <Word label="Choose music folder" on onPress={start} />
        <Word label="Privacy" onPress={() => router.push("/privacy")} />
        {note ? <Mono c={color.vermilion}>{note}</Mono> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
