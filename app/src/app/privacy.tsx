import { useRouter } from "expo-router";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Mono, Narrow, Serif, Word } from "../obi";
import { color } from "../theme/tokens";

/** The privacy policy, inside the app (Play requires it reachable there), the same as the website's. */
export default function Privacy() {
  const router = useRouter();
  const part = (title: string, text: string) => (
    <>
      <Mono style={{ marginTop: 10 }}>{title}</Mono>
      <Narrow c={color.paper}>{text}</Narrow>
    </>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.night }} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 8 }}>
        <Serif accessibilityRole="header" size={40}>Privacy</Serif>
        <Narrow>SAICS has no account, no server of its own, no analytics and no ads.</Narrow>
        {part("YOUR MUSIC", "SAICS reads the folder you choose and the songs in Download, and analyses them on this phone. Your songs are never uploaded and never changed. What it learns stays in the app's own storage; uninstalling the app removes it.")}
        {part("WHAT IT REMEMBERS", "The songs you played, the ones you liked and your settings, on this phone only. Last ride, on the helmet screen, has a Clear button for its list. Nothing is backed up or sent; uninstalling the app removes all of it. Songs marked Don't loop, and versions you merge or split, are saved in a small .saics folder inside your music folder; it stays until you delete it.")}
        {part("PERMISSIONS", "Notifications show the playback card, which keeps headset and helmet buttons working with the screen off. Music and audio access finds songs you download. Both are optional.")}
        {part("LYRICS AND COVERS", "Looking up lyrics is off until you switch on \"Find lyrics online\". Then, for each song you play, SAICS guesses its title and artist from the file name and sends only those two, to LRCLIB. It sees your internet address, as any website does. The lyrics it answers with stay in the app's own storage. With it off, nothing leaves your phone. Covers come from inside your music files.")}
        {part("GEMINI", "The phone has no Gemini features. On the website they stay locked until you add your own key.")}
        {part("QUESTIONS", "Open an issue on the project's GitHub page.")}
        <Word label="Back" onPress={() => router.back()} style={{ marginTop: 16 }} />
      </ScrollView>
    </SafeAreaView>
  );
}
