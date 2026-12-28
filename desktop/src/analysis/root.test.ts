import { expect, it } from "vitest";
import { siteRoot } from "./root";

it("finds the app's own folder from where the worker was loaded", () => {
  expect(siteRoot("https://x.github.io/Audio-Orchestration/app/assets/worker-1.js", false)).toBe("https://x.github.io/Audio-Orchestration/app/");
  expect(siteRoot("http://127.0.0.1:5193/assets/worker-1.js", false)).toBe("http://127.0.0.1:5193/");
  expect(siteRoot("http://localhost:5190/src/analysis/worker.ts?worker_file&type=module", true)).toBe("http://localhost:5190/");
});
