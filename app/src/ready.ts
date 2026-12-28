/** Whether the main screens show, or the welcome: `opening` is the first look at the library after the app opens. */
export const homeReady = (was: boolean, opening: boolean, songs: number): boolean => songs > 0 || (was && !opening);
