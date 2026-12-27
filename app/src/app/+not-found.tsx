import { Redirect } from "expo-router";

/** A wrong or old saics:// link opens the app where it always opens. */
export default function NotFound() {
  return <Redirect href="/" />;
}
