import { useIsFocused } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";

import Crate from "../screens/Crate";
import Helmet from "../screens/Helmet";
import Ride from "../screens/Ride";
import Stations from "../screens/Stations";
import Welcome from "../screens/Welcome";
import SaicsPlayer from "../../modules/saics-player";
import { homeReady } from "../ready";
import { color } from "../theme/tokens";
import { useLibrary } from "../usePlayer";

/** The main screens, side by side: swipe between them. There's no bar to tap. */
export default function Home() {
  const { width } = useWindowDimensions();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  // First run (no music folder yet, or one without a song): explain, then ask.
  const [ready, setReady] = useState(() => !!SaicsPlayer.getFolder());
  const { tracks, loading } = useLibrary();
  const opening = useRef(true);
  useEffect(() => {
    if (loading) return;
    const first = opening.current;
    opening.current = false;
    setReady((was) => homeReady(was, first, tracks.length));
  }, [loading, tracks]);
  const [page, setPage] = useState(0);
  const focused = useIsFocused(); // the record is drawn for the page in front only
  if (!ready) return <Welcome onDone={() => setReady(true)} />;
  return (
    <ScrollView ref={pager} horizontal pagingEnabled
      // Off the Helmet screen, a press must do its job again: "Learn the buttons" ends.
      onMomentumScrollEnd={(e) => {
        const at = Math.round(e.nativeEvent.contentOffset.x / width);
        setPage(at);
        if (at !== 2) SaicsPlayer.setButtonTour(false).catch(() => {});
      }}
      showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: color.night }}>
      <View style={{ width }}><Stations showing={focused && page === 0} onOpenHelmet={() => pager.current?.scrollTo({ x: width * 2, animated: true })} /></View>
      <View style={{ width }}><Crate /></View>
      <View style={{ width }}><Helmet /></View>
      <View style={{ width }}><Ride showing={focused && page === 3} /></View>
    </ScrollView>
  );
}
