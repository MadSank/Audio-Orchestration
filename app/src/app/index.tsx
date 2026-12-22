import { type ComponentRef, useRef, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";

import Crate from "../screens/Crate";
import Helmet from "../screens/Helmet";
import Ride from "../screens/Ride";
import Stations from "../screens/Stations";
import Welcome from "../screens/Welcome";
import SaicsPlayer from "../../modules/saics-player";
import { color } from "../theme/tokens";

/** The main screens, side by side: swipe between them. There's no bar to tap. */
export default function Home() {
  const { width } = useWindowDimensions();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  // First run (no music folder yet): explain, then ask.
  const [ready, setReady] = useState(() => !!SaicsPlayer.getFolder());
  if (!ready) return <Welcome onDone={() => setReady(true)} />;
  return (
    <ScrollView ref={pager} horizontal pagingEnabled
      // Off the Helmet screen, a press must do its job again: "Learn the buttons" ends.
      onMomentumScrollEnd={(e) => { if (Math.round(e.nativeEvent.contentOffset.x / width) !== 2) SaicsPlayer.setButtonTour(false).catch(() => {}); }}
      showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: color.night }}>
      <View style={{ width }}><Stations onOpenHelmet={() => pager.current?.scrollTo({ x: width * 2, animated: true })} /></View>
      <View style={{ width }}><Crate /></View>
      <View style={{ width }}><Helmet /></View>
      <View style={{ width }}><Ride /></View>
    </ScrollView>
  );
}
