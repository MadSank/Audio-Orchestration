/** The keyboard and media keys, behind the "?" in the corner. */
export function Keys({ experiments = false }: { experiments?: boolean }) {
  const rows: [string, string][] = [
    ["Space", "Play or pause"],
    ["→  or  Next key", "Next portal, or a new song"],
    ["→ → or Shift+→", "A new song now"],
    ["←  or  Prev key", "From the top, or the song before"],
    ["← ←", "Forever on or off"],
    ["F", "Forever on or off"],
    ["S", "Shuffle on or off (off: the crate's order)"],
    ["R", "The road, or the record alone"],
    ["V", "Speed: Normal, Slowed, Sped up, Nightcore"],
    ...(experiments ? ([["X", "New: Not again, or bring the song back"], ["L", "New: More like this, from the song playing"]] as [string, string][]) : []),
  ];
  return (
    <div className="keys">
      {rows.map(([k, v]) => (
        <span key={k} style={{ display: "contents" }}>
          <span className="mono">{k}</span>
          <span className="serif" style={{ fontSize: 18 }}>{v}</span>
        </span>
      ))}
      <p className="mono" style={{ gridColumn: "1 / -1", marginTop: 16 }}>
        THE MEDIA KEYS ON YOUR KEYBOARD AND HEADPHONES WORK TOO, EVEN WITH THE WINDOW IN THE BACKGROUND.
      </p>
      <p className="mono" style={{ gridColumn: "1 / -1" }}>
        IN THE JUKEBOX, NEXT GOES TO THE NEXT SLOT'S SONG, AND PREVIOUS IN A SONG'S FIRST 5 SECONDS GOES BACK A SLOT.
      </p>
      <a className="word" href="../" target="_blank" rel="noopener" style={{ gridColumn: "1 / -1", fontSize: 18, textDecoration: "none" }}>
        How the jumping works
      </a>
    </div>
  );
}
