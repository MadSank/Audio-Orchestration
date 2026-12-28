// Checks the built site (dist/) before it goes anywhere: no development music endpoint, no
// personal details, and no web address the app could call other than the ones the privacy page
// names. Run after `npm run build`: node tools/check-dist.mjs
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve(import.meta.dirname, "../dist");
const forbidden = [
  ["the dev server's music endpoint", /__music/],
  ["the dev music setting", /SAICS_MUSIC/],
  ["a Windows home path", /[A-Za-z]:[\\/]+Users[\\/]/i],
  ["an email address", /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/],
  // It worked on the dev server and pointed outside the app once published (8 to 28 December 2026).
  ["an address made of the origin and \"./\"", /location\.origin\s*\+\s*["'`]\.\//],
  ["a Gemini key", /AIza[0-9A-Za-z_-]{30,}/],
];
// Words that must never ship but can't be written here (a name, a user name): a comma-separated
// list in CHECK_DIST_DENY, set on your own PC only.
for (const w of (process.env.CHECK_DIST_DENY ?? "").split(",").map((x) => x.trim()).filter(Boolean)) {
  forbidden.push([`a denied word (CHECK_DIST_DENY)`, { test: (text) => text.toLowerCase().includes(w.toLowerCase()) }]);
}
// Hosts our own code fetches (the rest of the URLs in the bundle are libraries' docs and namespaces).
const allowedFetch = new Set(["lrclib.net", "itunes.apple.com", "generativelanguage.googleapis.com"]);

const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|mjs|html|css|json|webmanifest)$/.test(e.name)) files.push(p);
  }
};
walk(dist);

let bad = 0;
const fetched = new Set();
for (const f of files) {
  const text = fs.readFileSync(f, "utf8");
  for (const [what, re] of forbidden) {
    if (re.test(text)) {
      console.log(`FAIL ${path.relative(dist, f)}: ${what}`);
      bad++;
    }
  }
  for (const m of text.matchAll(/fetch\(\s*[`"']https?:\/\/([^/`"'$]+)/g)) fetched.add(m[1]);
  // Service hosts named anywhere in the code (an address may be built from a constant).
  for (const m of text.matchAll(/\b(lrclib\.net|itunes\.apple\.com|[a-z0-9-]+\.googleapis\.com|api\.deezer\.com|[a-z0-9-]+\.firebaseio\.com|(?:www\.)?google-analytics\.com|(?:www\.)?googletagmanager\.com|[a-z0-9-]+\.sentry\.io)\b/g)) fetched.add(m[1]);
}
for (const h of fetched) {
  if (!allowedFetch.has(h)) {
    console.log(`FAIL the app calls ${h}, which the privacy page doesn't name`);
    bad++;
  }
}
console.log(`${files.length} files checked; hosts the app calls: ${[...fetched].sort().join(", ") || "none"}`);
process.exit(bad ? 1 : 0);
