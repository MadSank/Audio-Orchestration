import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import SaicsPlayer from "../../modules/saics-player";
import { ErrorLine } from "../ErrorLine";
import { freshen } from "../freshen";
import { Lookups } from "../Lookups";
import { color } from "../theme/tokens";
import { libraryChanged } from "../usePlayer";

export default function RootLayout() {
  // The Welcome screen explains the permissions and asks once. A "no" there is an answer: opening the
  // app again only looks for new songs, it doesn't ask again (Android's settings can still allow it).
  useEffect(() => {
    if (SaicsPlayer.getFolder()) SaicsPlayer.refreshAnalysis();
    const look = () => freshen(SaicsPlayer, Date.now()).then((scanned) => scanned && libraryChanged());
    look();
    const sub = AppState.addEventListener("change", (a) => a === "active" && look());
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.night }, animation: "fade" }}>
        <Stack.Screen name="now-playing" options={{ animation: "fade" }} />
        <Stack.Screen name="versions" options={{ animation: "fade" }} />
      </Stack>
      <ErrorLine />
      <Lookups />
    </SafeAreaProvider>
  );
}
