import { chmod, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadEmailInboxes } from "./email-files.ts";

const NAME = "email-inboxes.sandbox.json";
const DAMAGED = `~/.config/personalfinapp/${NAME} is damaged or unreadable. Fix or delete it, then restart the app.`;
const inbox = (n: number, address = `a${n}@example.com`) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, provider: "gmail", address, password: `MARK-PASSWORD-${n}`,
});
let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "finapp-email-files-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
const write = (content: unknown, mode = 0o600) =>
  writeFile(join(dir, NAME), typeof content === "string" ? content : JSON.stringify(content), { mode });

describe("loadEmailInboxes", () => {
  it("is empty without a file, and creates nothing", async () => {
    await expect(loadEmailInboxes(join(dir, "none"), NAME)).resolves.toEqual({ inboxes: [], setup: null });
    expect(await readdir(dir)).toEqual([]);
  });
  it("reads a private file", async () => {
    await write([inbox(1), inbox(2)]);
    await expect(loadEmailInboxes(dir, NAME)).resolves.toEqual({ inboxes: [inbox(1), inbox(2)], setup: null });
  });
  it("uses nothing from a file others can read", async () => {
    await write([inbox(1)]);
    await chmod(join(dir, NAME), 0o640);
    const result = await loadEmailInboxes(dir, NAME);
    expect(result.inboxes).toEqual([]);
    expect(result.setup).toContain("chmod 600");
    expect(result.setup).not.toContain("MARK");
  });
  it.each([
    ["not JSON", "[{MARK-PASSWORD"],
    ["an unknown key", [{ ...inbox(1), host: "evil.example" }]],
    ["another provider", [{ ...inbox(1), provider: "outlook" }]],
    ["six inboxes", [1, 2, 3, 4, 5, 6].map((n) => inbox(n))],
    ["a repeated id", [inbox(1), { ...inbox(1), address: "b@example.com" }]],
    ["a repeated address", [inbox(1, "Me@Example.com"), inbox(2, "me@example.com")]],
  ])("reports %s as damaged, with a fixed message", async (_name, content) => {
    await write(content);
    await expect(loadEmailInboxes(dir, NAME)).resolves.toEqual({ inboxes: [], setup: DAMAGED });
  });
});
