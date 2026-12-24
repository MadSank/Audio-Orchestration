// Makes a demo song away from the page, so nothing on it stutters.
import { SONGS, renderSong, findJumps } from "./song.js";
onmessage = async ({ data: i }) => {
  const r = await renderSong(SONGS[i], async () => {});
  const { jumps } = findJumps(r);
  postMessage({ i, r, jumps }, [r.samples.buffer]);
};
