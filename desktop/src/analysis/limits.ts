/** Song lengths SAICS analyses (seconds); kept apart so the page can check them without the model code. */
export const MIN_S = 20;
export const MAX_S = 15 * 60;

/** The listening model could not be downloaded or started: nothing to do with the song. */
export class NotReady extends Error {}
