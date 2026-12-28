/** Writes the build's file names into the service worker (public/sw.js), so it can keep them all on the first visit. */
export const stamp = (worker: string, files: string[]): string =>
  worker.replace("const FILES = [];", () => `const FILES = ${JSON.stringify([...files].sort())};`);
