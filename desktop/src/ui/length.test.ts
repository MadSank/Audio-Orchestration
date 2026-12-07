import { describe, expect, it } from "vitest";
import { readLength } from "./Length";

describe("readLength", () => {
  it("reads minutes:seconds, plain seconds and decimals, and refuses the rest", () => {
    expect(readLength("1:30")).toBe(90);
    expect(readLength(" 90 ")).toBe(90);
    expect(readLength("2:05.5")).toBe(125.5);
    expect(readLength("1m30")).toBeNaN();
    expect(readLength("")).toBeNaN();
  });
});
