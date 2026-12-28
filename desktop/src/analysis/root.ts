/**
 * The folder the app is served from, with its models/ and ort/, seen from the worker's own address.
 * The built worker is in assets/; the dev server's is in src/analysis/. (Vite's BASE_URL is only
 * "./" here, which says nothing inside a worker.)
 */
export const siteRoot = (worker: string, dev: boolean): string => new URL(dev ? "/" : "../", worker).href;
