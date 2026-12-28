/**
 * Another music folder, once one is open. Remembers it and loads the page again, so nothing of the
 * old folder (its queue, plans, songs being read) stays behind. Returns what went wrong, or null.
 */
export async function changeFolder(d: {
  canPick: boolean;
  pick: () => Promise<FileSystemDirectoryHandle | null>;
  remember: (h: FileSystemDirectoryHandle) => Promise<void>;
  reload: () => void;
}): Promise<string | null> {
  if (d.canPick) {
    const h = await d.pick();
    if (!h) return null;
    try {
      await d.remember(h);
    } catch {
      return "This browser couldn't keep the new folder. Load this page again and choose it there.";
    }
  }
  d.reload(); // a browser that can't remember folders asks on the start page
  return null;
}
