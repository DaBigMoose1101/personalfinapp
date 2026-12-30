// AC4, AC5 and AC9: the inboxes, over the real IMAP source and a fake server.
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmail, type Email } from "./email.ts";
import { startFakeImap, type FakeImap } from "./fake-imap.ts";
import { createImapSource } from "./imap-source.ts";
import {
  EmailError, REFUSED_MESSAGE, SAMPLE_MODE_MESSAGE, TOO_MANY_INBOXES_MESSAGE, UNKNOWN_INBOX_MESSAGE, UNREACHABLE_MESSAGE, REMOVED_MESSAGE,
  type MailSource,
} from "./mail-source.ts";
import { currentRevision } from "./queue.ts";
import { createSampleSource } from "./sample-mail.ts";

const NAME = "email-inboxes.sandbox.json";
const PASSWORD = "MARKpasswordXYZ";
const input = (address = "me@example.com", password = PASSWORD, provider: "gmail" | "yahoo" = "gmail") => ({ provider, address, password });
const NOW = new Date("2026-05-04T03:02:01.000Z");

let dir: string;
let fake: FakeImap;
let opened: Email[];
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-email-"));
  fake = await startFakeImap({ password: PASSWORD, messages: [{ uid: 1, date: NOW, from: { name: "S", address: "s@s.example" }, subject: "one", body: { type: "text/plain", body: "hello" } }] });
  opened = [];
});
afterEach(async () => {
  for (const email of opened) await email.close();
  await fake.close();
  await rm(dir, { recursive: true, force: true });
});
async function open(source: MailSource = createImapSource(fake.endpoints)) {
  const email = await createEmail({ source, sample: false, configDir: dir, fileName: NAME, now: () => NOW });
  opened.push(email);
  return email;
}
const file = () => readFile(join(dir, NAME), "utf8");
const stored = async () => JSON.parse(await file()) as { id: string; address: string; password: string }[];
const fails = async (promise: Promise<unknown>, message: string, status: number) => {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(EmailError);
  expect(error).toMatchObject({ message, status });
  return error as Error;
};

describe("createEmail", () => {
  it("starts empty and writes nothing", async () => {
    const email = await open();
    expect(email.state()).toEqual({ sample: false, checking: false, setup: null, inboxes: [] });
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("connect", () => {
  it("signs in, then saves with mode 0600 and raises the revision", async () => {
    const email = await open();
    const revision = currentRevision();
    const state = await email.connect(input());
    expect(state.inboxes).toEqual([{ id: expect.any(String), name: "Gmail", provider: "gmail", address: "me@example.com", status: "ok", checkedAt: NOW.toISOString() }]);
    expect(currentRevision()).toBeGreaterThan(revision);
    expect((await stat(join(dir, NAME))).mode & 0o777).toBe(0o600);
    expect(await stored()).toEqual([{ id: state.inboxes[0]!.id, provider: "gmail", address: "me@example.com", password: PASSWORD }]);
    expect(await readdir(dir)).toEqual([NAME]);
    expect(JSON.stringify(state)).not.toContain(PASSWORD);
    expect((await open()).state().inboxes[0]).toMatchObject({ address: "me@example.com", status: "unchecked", checkedAt: null });
  });
  it("saves nothing when the password is refused, and keeps it out of the error (AC5)", async () => {
    const email = await open();
    const error = await fails(email.connect(input("me@example.com", "MARKwrong")), REFUSED_MESSAGE, 502);
    expect(`${error.stack}${JSON.stringify(error)}${String(error.cause)}`).not.toContain("MARKwrong");
    expect(await readdir(dir)).toEqual([]);
    expect(email.state().inboxes).toEqual([]);
  });
  it("replaces the password of the same address and keeps its id", async () => {
    const email = await open();
    const first = (await email.connect(input())).inboxes[0]!.id;
    fake.password = "newpassword";
    const state = await email.connect(input("ME@example.com", "newpassword"));
    expect(state.inboxes.map((i) => i.id)).toEqual([first]);
    expect(await stored()).toMatchObject([{ id: first, password: "newpassword" }]);
    await fails(email.connect(input("me@example.com", "bad")), REFUSED_MESSAGE, 502);
    expect(await stored()).toMatchObject([{ password: "newpassword" }]);
  });
  it("names inboxes in order and stops at 5 without signing in", async () => {
    const email = await open();
    await email.connect(input("a@x.example"));
    await email.connect(input("b@x.example", PASSWORD, "yahoo"));
    for (const address of ["c@x.example", "d@x.example", "e@x.example"]) await email.connect(input(address));
    expect(email.state().inboxes.map((i) => i.name)).toEqual(["Gmail", "Yahoo", "Gmail 2", "Gmail 3", "Gmail 4"]);
    const logins = fake.logins.length;
    await fails(email.connect(input("f@x.example")), TOO_MANY_INBOXES_MESSAGE, 409);
    expect(fake.logins).toHaveLength(logins);
    await email.connect(input("a@x.example"));
    expect(await stored()).toHaveLength(5);
  });
  it.each([
    ["readable by others", "[]", 0o644],
    ["damaged", "not json", 0o600],
  ])("connects and changes nothing when the file is %s", async (_name, content, mode) => {
    await writeFile(join(dir, NAME), content);
    await chmod(join(dir, NAME), mode);
    const email = await open();
    const setup = email.state().setup;
    expect(setup).toEqual(expect.any(String));
    await fails(email.connect(input()), setup!, 409);
    await fails(email.remove("00000000-0000-4000-8000-000000000001"), setup!, 409);
    email.check();
    expect(fake.peak()).toBe(0);
    expect(await file()).toBe(content);
    expect((await stat(join(dir, NAME))).mode & 0o777).toBe(mode);
  });
  it("keeps the list when the file can't be written", async () => {
    const email = await open();
    await mkdir(join(dir, NAME));
    await expect(email.connect(input())).rejects.toBeInstanceOf(Error);
    expect(email.state().inboxes).toEqual([]);
  });
});

describe("remove", () => {
  it("deletes the entry", async () => {
    const email = await open();
    await email.connect(input("a@x.example"));
    const id = (await email.connect(input("b@x.example"))).inboxes[1]!.id;
    const revision = currentRevision();
    expect((await email.remove(id)).inboxes.map((i) => i.address)).toEqual(["a@x.example"]);
    expect(currentRevision()).toBeGreaterThan(revision);
    expect(await stored()).toHaveLength(1);
    await fails(email.remove(id), UNKNOWN_INBOX_MESSAGE, 404);
    await fails(email.search({ inboxId: id, limit: 20, offset: 0 }), UNKNOWN_INBOX_MESSAGE, 404);
    await fails(email.read({ inboxId: id, messageId: "7-1" }), UNKNOWN_INBOX_MESSAGE, 404);
  });
  it("aborts that inbox's operations", async () => {
    const email = await open();
    const id = (await email.connect(input())).inboxes[0]!.id;
    fake.fetchDelay = 60_000;
    const search = fails(email.search({ inboxId: id, limit: 20, offset: 0 }), UNREACHABLE_MESSAGE, 502);
    await expect.poll(() => fake.open()).toBe(1);
    await email.remove(id);
    await search;
    await expect.poll(() => fake.open()).toBe(0);
    expect(email.state().inboxes).toEqual([]);
  });
});

describe("removing during a sign-in", () => {
  /** A source whose sign-ins wait until released, one `release` per waiting check. */
  async function gated() {
    const waiting: (() => void)[] = [];
    const source: MailSource = {
      ...createImapSource(fake.endpoints),
      check: () => new Promise<void>((done) => waiting.push(done)),
    };
    const email = await open(source);
    const release = () => waiting.shift()!();
    const connect = async (value = input()) => {
      const done = email.connect(value);
      release();
      return done;
    };
    return { email, release, connect };
  }

  it("does not save a reconnect of the removed inbox, or its password", async () => {
    const { email, release, connect } = await gated();
    const id = (await connect()).inboxes[0]!.id;
    const again = email.connect(input("ME@example.com", "MARKsecondpassword"));
    await email.remove(id);
    release();
    await fails(again, REMOVED_MESSAGE, 409);
    expect(await stored()).toEqual([]);
    expect(await file()).not.toContain("MARK");
    expect(email.state().inboxes).toEqual([]);
    expect((await connect()).inboxes).toHaveLength(1);
  });
  it("also holds for a second first-time sign-in of the same address", async () => {
    const { email, release } = await gated();
    const first = email.connect(input());
    const second = email.connect(input());
    release();
    await email.remove((await first).inboxes[0]!.id);
    release();
    await fails(second, REMOVED_MESSAGE, 409);
    expect(await stored()).toEqual([]);
  });
  it("leaves a sign-in of another address alone", async () => {
    const { email, release, connect } = await gated();
    const id = (await connect()).inboxes[0]!.id;
    const other = email.connect(input("other@example.com"));
    await email.remove(id);
    release();
    expect((await other).inboxes.map((i) => i.address)).toEqual(["other@example.com"]);
  });
});

describe("search, read and check", () => {
  it("passes the query on and records the status", async () => {
    await (await open()).connect(input());
    const email = await open();
    const inboxId = email.state().inboxes[0]!.id;
    await expect(email.search({ inboxId, text: "one", limit: 20, offset: 0 })).resolves.toMatchObject({ total: 1 });
    expect(email.state().inboxes[0]).toMatchObject({ status: "ok", checkedAt: NOW.toISOString() });
    await expect(email.read({ inboxId, messageId: "7-1" })).resolves.toMatchObject({ body: "hello" });
    await expect(email.read({ inboxId, messageId: "7-2" })).rejects.toMatchObject({ status: 400 });
    expect(email.state().inboxes[0]!.status).toBe("ok");
    fake.password = "changed";
    await fails(email.search({ inboxId, limit: 20, offset: 0 }), REFUSED_MESSAGE, 502);
    expect(email.state().inboxes[0]!.status).toBe("refused");
    fake.password = PASSWORD;
    fake.dropOn = "EXAMINE";
    await fails(email.read({ inboxId, messageId: "7-1" }), UNREACHABLE_MESSAGE, 502);
    expect(email.state().inboxes[0]!.status).toBe("unreachable");
  });
  it("never passes on another error", async () => {
    await (await open()).connect(input());
    const boom = async () => { throw new Error(`boom ${PASSWORD}`); };
    const email = await open({ check: boom, search: boom, read: boom });
    const inboxId = email.state().inboxes[0]!.id;
    const error = await fails(email.search({ inboxId, limit: 1, offset: 0 }), UNREACHABLE_MESSAGE, 502);
    expect(`${error.stack}${String(error.cause)}`).not.toContain(PASSWORD);
    await fails(email.connect(input("n@x.example")), UNREACHABLE_MESSAGE, 502);
    email.check();
    await expect.poll(() => email.state().checking).toBe(false);
    expect(email.state().inboxes[0]!.status).toBe("unreachable");
  });
  it("checks all inboxes in the background", async () => {
    const first = await open();
    await first.connect(input("a@x.example"));
    await first.connect(input("b@x.example"));
    const release: (() => void)[] = [];
    const check = vi.fn(() => new Promise<void>((done) => release.push(done)));
    const email = await open({ check, search: vi.fn(), read: vi.fn() });
    expect(email.check().checking).toBe(true);
    expect(email.check().checking).toBe(true);
    expect(check).toHaveBeenCalledTimes(2);
    release[0]!();
    await new Promise((done) => setTimeout(done, 10));
    expect(email.state().checking).toBe(true);
    release[1]!();
    await expect.poll(() => email.state().checking).toBe(false);
    expect(email.state().inboxes.map((i) => i.status)).toEqual(["ok", "ok"]);
  });
  it("is not checking when there is nothing to check", async () => {
    expect((await open()).check()).toMatchObject({ checking: false, inboxes: [] });
  });
});

describe("close (AC9)", () => {
  it("aborts everything and leaves no connection", async () => {
    const email = await open();
    const inboxId = (await email.connect(input())).inboxes[0]!.id;
    fake.fetchDelay = 60_000;
    const searches = [1, 2, 3, 4].map(() => fails(email.search({ inboxId, limit: 20, offset: 0 }), UNREACHABLE_MESSAGE, 502));
    await expect.poll(() => fake.open()).toBe(3);
    await email.close();
    await email.close();
    await Promise.all(searches);
    await expect.poll(() => fake.open()).toBe(0);
    await fails(email.search({ inboxId, limit: 20, offset: 0 }), UNREACHABLE_MESSAGE, 502);
  });
  it("stops a connect that is still signing in", async () => {
    const email = await open();
    fake.silent = true;
    const connecting = fails(email.connect(input()), UNREACHABLE_MESSAGE, 502);
    await expect.poll(() => fake.open()).toBe(1);
    await email.close();
    await connecting;
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("sample mode (AC11)", () => {
  it("shows the made-up inbox, reads no file and refuses changes", async () => {
    await writeFile(join(dir, NAME), "not json", { mode: 0o600 });
    const email = await createEmail({ source: createSampleSource(async () => null), sample: true, configDir: dir, fileName: NAME });
    opened.push(email);
    const inboxId = email.state().inboxes[0]!.id;
    expect(email.state()).toMatchObject({ sample: true, setup: null, inboxes: [{ name: "Gmail", address: "receipts@example.com", status: "unchecked" }] });
    await fails(email.connect(input()), SAMPLE_MODE_MESSAGE, 409);
    await fails(email.remove(inboxId), SAMPLE_MODE_MESSAGE, 409);
    await expect(email.search({ inboxId, limit: 2, offset: 0 })).resolves.toMatchObject({ total: 10 });
    expect(await file()).toBe("not json");
    expect(fake.peak()).toBe(0);
  });
});
