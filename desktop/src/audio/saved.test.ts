import { describe, expect, it } from "vitest";
import { readLiked } from "./saved";

const store = (v: string | null) => ({ getItem: () => v });

describe("what the browser kept between visits", () => {
  it("reads the liked songs, and starts empty when the saved value is broken or not a list", () => {
    expect([...readLiked(store('["a.mp3","b.mp3"]'))]).toEqual(["a.mp3", "b.mp3"]);
    expect([...readLiked(store(null))]).toEqual([]);
    expect([...readLiked(store("{broken"))]).toEqual([]);
    expect([...readLiked(store('{"a":1}'))]).toEqual([]);
    expect([...readLiked(store('["a.mp3", 3, null]'))]).toEqual(["a.mp3"]);
  });
});
