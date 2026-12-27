// A wrong or old saics:// link must land in the app, not on the router's developer pages.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const app = path.resolve(import.meta.dirname, "..");

test("an unknown link goes to the home screen, and the list of routes isn't in the app", () => {
  const page = path.join(app, "src/app/+not-found.tsx");
  assert.ok(fs.existsSync(page), "src/app/+not-found.tsx is missing");
  assert.match(fs.readFileSync(page, "utf8"), /<Redirect href="\/"/);
  const { plugins } = JSON.parse(fs.readFileSync(path.join(app, "app.json"), "utf8")).expo;
  const router = plugins.find((p) => p[0] === "expo-router");
  assert.equal(router?.[1]?.sitemap, false);
});
