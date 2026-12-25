/** Design tokens: the unwinding record (experiments/11-unwound, the look the owner picked). Screens use these only, never raw values. */
export const color = {
  night: "#050403",
  ride: "#000000",
  vinyl: "#0D0B09",
  groove: "#2A241D",
  grooveLit: "#3A332A",
  paper: "#EEE5D3",
  paperDim: "#B9AE9A",
  vermilion: "#F0482A", // the label, and anything filled
  ember: "#FF6A4A", // the same red as words and thin lines, light enough to read on black
  unread: "#857B69",
} as const;

/** Embedded fonts (static instances; on Android the family is the file name). */
export const font = {
  head: "Archivo-W112", // headings; a song's title picks its own width (src/fit.ts)
  text: "Archivo-Text", // names, buttons and readings
  narrow: "ArchivoNarrow-Regular", // sentences
  narrowSemi: "ArchivoNarrow-SemiBold",
  narrowBold: "ArchivoNarrow-Bold", // labels
} as const;

export const target = { min: 48 } as const;
