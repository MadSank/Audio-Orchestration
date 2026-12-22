import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { PermissionsAndroid, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import SaicsPlayer from "../../modules/saics-player";
import { ErrorLine } from "../ErrorLine";
import { Lookups } from "../Lookups";
import { color } from "../theme/tokens";

export default function RootLayout() {
  // Notifications: the media card, the status bar chip and the island. Media: new songs in Download.
  // On first run the Welcome screen explains these and asks; afterwards this only re-checks.
  useEffect(() => {
    if (Platform.OS === "android" && Platform.Version >= 33 && SaicsPlayer.getFolder()) {
      PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO,
      ])
        .then(() => SaicsPlayer.refreshAnalysis())
        .catch(() => {});
    }
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.night }, animation: "fade" }}>
        <Stack.Screen name="now-playing" options={{ animation: "slide_from_bottom" }} />
        <Stack.Screen name="versions" options={{ animation: "fade" }} />
      </Stack>
      <ErrorLine />
      <Lookups />
    </SafeAreaProvider>
  );
}
