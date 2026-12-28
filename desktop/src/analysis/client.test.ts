import { afterEach, describe, expect, it, vi } from "vitest";
import { runJob, useWorkerFactory } from "./client";
import { NotReady } from "./limits";

class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onmessageerror: ((e: unknown) => void) | null = null;
  posted: { id: number }[] = [];
  ended = false;
  constructor() {
    FakeWorker.made.push(this);
  }
  postMessage(job: { id: number }) {
    this.posted.push(job);
  }
  terminate() {
    this.ended = true;
  }
}

afterEach(() => {
  FakeWorker.made = [];
  vi.useRealTimers();
});

describe("the analysis worker", () => {
  it("fails every waiting song when the worker crashes, and starts a new worker for the next", async () => {
    useWorkerFactory(() => new FakeWorker() as unknown as Worker);
    const a = runJob([new Float32Array(4)]);
    const b = runJob([new Float32Array(4)]);
    FakeWorker.made[0].onerror?.({ message: "out of memory" });
    await expect(a).rejects.toThrow(/worker/);
    await expect(b).rejects.toThrow(/worker/);
    expect(FakeWorker.made[0].ended).toBe(true);
    void runJob([new Float32Array(4)]).catch(() => {});
    expect(FakeWorker.made).toHaveLength(2);
  });

  it("tells a missing model apart from a song that can't be read", async () => {
    useWorkerFactory(() => new FakeWorker() as unknown as Worker);
    const a = runJob([new Float32Array(4)]);
    const b = runJob([new Float32Array(4)]);
    const [w] = FakeWorker.made;
    w.onmessage?.({ data: { id: w.posted[0].id, error: "HTTP 503", notReady: true } } as MessageEvent);
    w.onmessage?.({ data: { id: w.posted[1].id, error: "odd song" } } as MessageEvent);
    await expect(a).rejects.toBeInstanceOf(NotReady);
    await expect(b).rejects.not.toBeInstanceOf(NotReady);
  });

  it("a worker that never got going is not the song's fault; one that stops in the middle may be", async () => {
    useWorkerFactory(() => new FakeWorker() as unknown as Worker);
    const a = runJob([new Float32Array(4)]);
    FakeWorker.made[0].onerror?.({ message: "" });
    await expect(a).rejects.toBeInstanceOf(NotReady);
    const b = runJob([new Float32Array(4)]);
    const w = FakeWorker.made[1];
    w.onmessage?.({ data: { id: w.posted[0].id, stage: "listening" } } as MessageEvent);
    w.onerror?.({ message: "out of memory" });
    await expect(b).rejects.not.toBeInstanceOf(NotReady);
  });

  it("gives up on a song that takes too long, and restarts the worker", async () => {
    vi.useFakeTimers();
    useWorkerFactory(() => new FakeWorker() as unknown as Worker);
    const a = runJob([new Float32Array(4)]);
    const caught = expect(a).rejects.toThrow(/too long/);
    vi.advanceTimersByTime(5 * 60_000);
    await caught;
    expect(FakeWorker.made[0].ended).toBe(true);
  });
});
