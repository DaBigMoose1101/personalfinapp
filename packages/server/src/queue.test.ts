import { describe, expect, it } from "vitest";
import { currentRevision, enqueue } from "./queue.ts";

describe("the queue and its revision", () => {
  it("starts at 1", () => {
    expect(currentRevision()).toBe(1);
  });

  it("goes up once per settled task, before the caller's promise settles", async () => {
    const before = currentRevision();
    const seen = await enqueue(async () => currentRevision()).then((inside) => [inside, currentRevision()]);
    expect(seen).toEqual([before, before + 1]);
    const error = new Error("no");
    const failed = await enqueue(async () => {
      throw error;
    }).catch((e: unknown) => [e, currentRevision()]);
    expect(failed).toEqual([error, before + 2]);
  });

  it("goes up when a task throws synchronously, and later tasks still run", async () => {
    const before = currentRevision();
    await expect(enqueue((): Promise<void> => {
      throw new Error("sync");
    })).rejects.toThrow("sync");
    expect(await enqueue(async () => 5)).toBe(5);
    expect(currentRevision()).toBe(before + 2);
  });

  it("runs tasks one at a time, in order", async () => {
    const log: string[] = [];
    const task = (name: string, ms: number) => enqueue(async () => {
      log.push(`start ${name}`);
      await new Promise((done) => setTimeout(done, ms));
      log.push(`end ${name}`);
    });
    await Promise.all([task("a", 20), task("b", 0)]);
    expect(log).toEqual(["start a", "end a", "start b", "end b"]);
  });
});
