import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer, type Socket } from "node:net";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startFakeImap, type FakeImap, type FakeMessage, type FakePart } from "./fake-imap.ts";
import {
  createImapSource, createSlots, imapUser, PROVIDER_ENDPOINTS, searchCriteria, toSummary,
} from "./imap-source.ts";
import {
  EmailError, GONE_MESSAGE, REFUSED_MESSAGE, TOO_SLOW_MESSAGE, UNREACHABLE_MESSAGE,
  type MailAccount, type MailQuery,
} from "./mail-source.ts";
import { MAX_BODY_BYTES } from "./mime-text.ts";

const account: MailAccount = { id: "i1", provider: "gmail", address: "receipts@example.com", password: "app-password" };
const text = (body: string, more: Partial<Extract<FakePart, { type: string }>> = {}): FakePart => ({ type: "text/plain", charset: "utf-8", body, ...more });
const message = (uid: number, day: string, subject: string, body: FakePart = text("x"), name = "Shop", address = "shop@shop.example"): FakeMessage =>
  ({ uid, date: new Date(`${day}T12:00:00Z`), from: { name, address }, subject, body });
const signal = () => new AbortController().signal;
const q = (more: Partial<MailQuery> = {}): MailQuery => ({ limit: 20, offset: 0, ...more });

let fake: FakeImap;
beforeEach(async () => {
  fake = await startFakeImap({ messages: [
    message(3, "2026-03-01", "Alpha receipt", text('Coffee at "Corner" \\ café')),
    message(5, "2026-03-02", "Beta invoice", text("Tea"), "Büro Nord", "billing@nord.example"),
    message(8, "2026-03-03", "Gamma receipt", text("Cake")),
  ] });
});
afterEach(async () => { await fake.close(); });
const source = () => createImapSource(fake.endpoints);
const ids = async (query: MailQuery) => (await source().search(account, query, signal())).messages.map((m) => m.messageId);
const rejectsWith = async (promise: Promise<unknown>, message: string, status: number) => {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(EmailError);
  expect(error).toMatchObject({ message, status });
  expect((error as Error).cause).toBeUndefined();
  return error as Error;
};
const readOne = async (body: FakePart) => {
  fake.messages = [message(1, "2026-03-01", "s", body)];
  return source().read(account, "7-1", signal());
};
const fetchedSections = () => fake.commands.join("\n").match(/BODY\.PEEK\[[\d.]*\]/g) ?? [];

describe("imapUser", () => {
  it("is the full address, except for iCloud", () => {
    for (const provider of ["gmail", "yahoo", "fastmail"] as const) expect(imapUser({ ...account, provider })).toBe(account.address);
    expect(imapUser({ ...account, provider: "icloud", address: "jo.hn@icloud.com" })).toBe("jo.hn");
  });
});

describe("createSlots", () => {
  it("lets 3 of a key in, then one per release, in order", async () => {
    const slots = createSlots(3);
    const first = await Promise.all([1, 2, 3].map(() => slots.acquire("a", signal())));
    const got: number[] = [];
    const fourth = slots.acquire("a", signal()).then((r) => { got.push(4); return r; });
    const fifth = slots.acquire("a", signal()).then((r) => { got.push(5); return r; });
    await slots.acquire("b", signal());
    await new Promise((done) => setTimeout(done, 20));
    expect(got).toEqual([]);
    first[0]!();
    first[0]!();
    await fourth;
    await new Promise((done) => setTimeout(done, 20));
    expect(got).toEqual([4]);
    first[1]!();
    await fifth;
  });
  it("drops an aborted waiter without using a slot", async () => {
    const slots = createSlots(1);
    const release = await slots.acquire("a", signal());
    const controller = new AbortController();
    const waiting = expect(slots.acquire("a", controller.signal)).rejects.toBeInstanceOf(Error);
    controller.abort();
    await waiting;
    await expect(slots.acquire("z", controller.signal)).rejects.toBeInstanceOf(Error);
    release();
    (await slots.acquire("a", signal()))();
    (await slots.acquire("z", signal()))();
  });
});

describe("searchCriteria", () => {
  it("builds each criterion, with `to` inclusive", () => {
    expect(searchCriteria(q())).toEqual({ all: true });
    expect(searchCriteria(q({ text: "a b", sender: "x@y", from: "2026-01-31", to: "2026-12-31", limit: 3, offset: 2 }))).toEqual({
      text: "a b", from: "x@y", since: new Date("2026-01-31T00:00:00Z"), before: new Date("2027-01-01T00:00:00Z"),
    });
  });
});

describe("searchCriteria across a clock change", () => {
  it.each([
    ["America/New_York", "2026-11-01", "2026-11-02"],
    ["America/New_York", "2026-03-07", "2026-03-08"],
    ["Europe/London", "2026-03-28", "2026-03-29"],
    ["Australia/Sydney", "2026-04-04", "2026-04-05"],
  ])("ends at UTC midnight after `to` in %s for %s", (zone, to, next) => {
    const before = process.env.TZ;
    process.env.TZ = zone;
    try {
      expect(searchCriteria(q({ to }))).toEqual({ before: new Date(`${next}T00:00:00.000Z`) });
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });
});

describe("logging (AC5)", () => {
  // A child process, so that a logger writing straight to the file descriptor is seen too.
  it("writes nothing while signing in, also when the server echoes the password", async () => {
    const here = (name: string) => JSON.stringify(new URL(name, import.meta.url).href);
    const script = `
      import { startFakeImap } from ${here("./fake-imap.ts")};
      import { createImapSource } from ${here("./imap-source.ts")};
      const fake = await startFakeImap({ password: "MARKrightpassword" });
      const source = createImapSource(fake.endpoints);
      const account = { id: "a", provider: "gmail", address: "r@example.com", password: "MARKrightpassword" };
      const signal = new AbortController().signal;
      await source.check(account, signal);
      await source.search(account, { limit: 1, offset: 0 }, signal);
      const refused = await source.check({ ...account, password: "MARKwrongpassword" }, signal).then(() => false, () => true);
      await fake.close();
      process.exitCode = refused && fake.logins.length === 3 ? 0 : 1;
    `;
    const { stdout, stderr } = await promisify(execFile)(process.execPath, ["--input-type=module", "-e", script], {
      cwd: fileURLToPath(new URL(".", import.meta.url)),
      env: { PATH: process.env.PATH },
    });
    expect({ stdout, stderr }).toEqual({ stdout: "", stderr: "" });
  });
});

describe("toSummary", () => {
  it("copies the envelope, time and attachment count", () => {
    expect(toSummary({
      seq: 1, uid: 9, internalDate: "2026-03-01T10:00:00.000Z",
      envelope: { subject: "S", from: [{ name: "N", address: "a@b" }] },
      bodyStructure: { type: "multipart/mixed", childNodes: [{ part: "1", type: "application/pdf", disposition: "attachment" }] },
    } as never, "7")).toEqual({ messageId: "7-9", receivedAt: "2026-03-01T10:00:00.000Z", attachments: 1, senderName: "N", senderAddress: "a@b", subject: "S" });
  });
  it("copes with a message that has none", () => {
    expect(toSummary({ seq: 1, uid: 2 } as never, "7")).toEqual({
      messageId: "7-2", receivedAt: "1970-01-01T00:00:00.000Z", attachments: 0, senderName: "", senderAddress: "", subject: "",
    });
  });
});

describe("the provider hosts (AC3)", () => {
  it("are the four fixed ones on port 993", () => {
    expect(PROVIDER_ENDPOINTS).toEqual({
      gmail: { host: "imap.gmail.com", port: 993 }, icloud: { host: "imap.mail.me.com", port: 993 },
      yahoo: { host: "imap.mail.yahoo.com", port: 993 }, fastmail: { host: "imap.fastmail.com", port: 993 },
    });
  });
  it("sends a TLS handshake first, never a command", async () => {
    const chunks: Buffer[] = [];
    const server = createTcpServer((socket: Socket) => {
      socket.on("error", () => {});
      socket.on("data", (c) => { chunks.push(c); socket.end("* OK plain\r\n"); });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const endpoint = { host: "127.0.0.1", port: (server.address() as { port: number }).port };
    await rejectsWith(createImapSource({ ...fake.endpoints, gmail: endpoint }).check(account, signal()), UNREACHABLE_MESSAGE, 502);
    server.close();
    const sent = Buffer.concat(chunks);
    expect(sent[0]).toBe(0x16);
    expect(sent.toString("latin1")).not.toContain("app-password");
  });
  it("refuses an untrusted certificate before signing in", async () => {
    const { ca: _ca, ...untrusted } = fake.endpoints.gmail;
    await rejectsWith(createImapSource({ ...fake.endpoints, gmail: untrusted }).check(account, signal()), UNREACHABLE_MESSAGE, 502);
    expect(fake.logins).toEqual([]);
    expect(fake.commands).toEqual([]);
  });
});

describe("the IMAP source", () => {
  it("signs in with the provider's user name, and closes", async () => {
    await source().check(account, signal());
    await source().check({ ...account, provider: "icloud", address: "me@icloud.com" }, signal());
    expect(fake.logins).toEqual([{ user: "receipts@example.com", password: "app-password" }, { user: "me", password: "app-password" }]);
    await expect.poll(() => fake.open()).toBe(0);
  });
  it("says when the sign-in is refused, without the server's words (AC5)", async () => {
    const error = await rejectsWith(source().check({ ...account, password: "MARK-wrong-secret" }, signal()), REFUSED_MESSAGE, 502);
    expect(`${error.stack} ${JSON.stringify(error)}`).not.toContain("MARK-wrong-secret");
    await expect.poll(() => fake.open()).toBe(0);
  });

  it("only ever reads (AC2)", async () => {
    const before = JSON.stringify(fake.messages);
    await source().check(account, signal());
    await source().search(account, q(), signal());
    await source().read(account, "7-3", signal());
    expect(fake.commands.filter((c) => c === "EXAMINE INBOX")).toHaveLength(3);
    for (const command of fake.commands) {
      expect(command).not.toMatch(/^(UID )?(SELECT|STORE|COPY|MOVE|APPEND|EXPUNGE|DELETE|CREATE|RENAME)\b/i);
      expect(command).not.toMatch(/BODY\[|RFC822(\.TEXT)?(?![.\w])/);
    }
    expect(JSON.stringify(fake.messages)).toBe(before);
  });
  it("has no call that sends or changes mail in the server's source (AC2)", async () => {
    const dir = fileURLToPath(new URL(".", import.meta.url));
    const files = (await readdir(dir)).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts") && !n.startsWith("fake-"));
    const code = (await Promise.all(files.map((n) => readFile(dir + n, "utf8")))).join("\n");
    const statements = code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
    expect(statements).toContain("readOnly: true }");
    expect(code).not.toMatch(/\.(messageFlagsAdd|messageFlagsSet|messageFlagsRemove|setFlagColor|messageDelete|messageMove|messageCopy|mailboxCreate|mailboxDelete|mailboxRename|mailboxSubscribe|mailboxUnsubscribe|sendMail)\s*\(/);
    expect(code).not.toMatch(/client\.append\s*\(|from "(nodemailer|smtp)/);
  });

  describe("search (AC6)", () => {
    it("lists everything newest first with envelopes only", async () => {
      const page = await source().search(account, q(), signal());
      expect(page.total).toBe(3);
      expect(page.messages[0]).toEqual({
        messageId: "7-8", receivedAt: "2026-03-03T12:00:00.000Z", attachments: 0,
        senderName: "Shop", senderAddress: "shop@shop.example", subject: "Gamma receipt",
      });
      expect(page.messages.map((m) => m.messageId)).toEqual(["7-8", "7-5", "7-3"]);
      expect(fetchedSections()).toEqual([]);
    });
    it("filters by text, sender and inclusive dates, alone and together", async () => {
      expect(await ids(q({ text: "receipt" }))).toEqual(["7-8", "7-3"]);
      expect(await ids(q({ text: '"Corner" \\ café' }))).toEqual(["7-3"]);
      expect(await ids(q({ sender: "büro" }))).toEqual(["7-5"]);
      expect(await ids(q({ sender: "nord.example" }))).toEqual(["7-5"]);
      expect(await ids(q({ from: "2026-03-02" }))).toEqual(["7-8", "7-5"]);
      expect(await ids(q({ to: "2026-03-02" }))).toEqual(["7-5", "7-3"]);
      expect(await ids(q({ from: "2026-03-02", to: "2026-03-02" }))).toEqual(["7-5"]);
      expect(await ids(q({ text: "receipt", sender: "shop", from: "2026-03-02" }))).toEqual(["7-8"]);
      expect(await ids(q({ text: "nothing like it" }))).toEqual([]);
      expect(fake.commands.some((c) => c.includes("SINCE 02-Mar-2026"))).toBe(true);
    });
    it("pages, keeping the total, also past the end", async () => {
      expect(await ids(q({ limit: 2 }))).toEqual(["7-8", "7-5"]);
      expect(await ids(q({ limit: 2, offset: 2 }))).toEqual(["7-3"]);
      await expect(source().search(account, q({ offset: 10 }), signal())).resolves.toEqual({ total: 3, messages: [] });
    });
    it("works on an empty inbox", async () => {
      fake.messages = [];
      await expect(source().search(account, q(), signal())).resolves.toEqual({ total: 0, messages: [] });
    });
  });

  describe("read (AC7)", () => {
    it("reads a plain message", async () => {
      await expect(readOne(text("Total $5\nThanks"))).resolves.toEqual({
        messageId: "7-1", receivedAt: "2026-03-01T12:00:00.000Z", attachments: 0, senderName: "Shop",
        senderAddress: "shop@shop.example", subject: "s", body: "Total $5\nThanks", cut: false,
      });
    });
    it("turns an HTML-only message into text", async () => {
      expect((await readOne({ type: "text/html", body: "<p>Total <b>$9</b></p>" })).body).toBe("Total $9");
    });
    it("prefers HTML in an alternative, and falls back when it is empty", async () => {
      const alt = (html: string): FakePart => ({ multipart: "alternative", parts: [text("PLAIN"), { type: "text/html", body: html }] });
      expect((await readOne(alt("<p>RICH</p>"))).body).toBe("RICH");
      expect((await readOne(alt('<img src="x">'))).body).toBe("PLAIN");
    });
    it("joins mixed and nested parts, never fetching attachments or attached messages", async () => {
      const result = await readOne({ multipart: "mixed", parts: [
        { multipart: "alternative", parts: [text("plain one"), { multipart: "related", parts: [{ type: "text/html", body: "<p>one</p>" }, { type: "image/png", body: "IMG" }] }] },
        text("two"),
        { type: "application/pdf", body: "PDF", disposition: "attachment", filename: "a.pdf" },
        { message: text("INNERMARK") },
        text("NOTEMARK", { disposition: "attachment", filename: "n.txt" }),
      ] });
      expect(result.body).toBe("one\n\ntwo");
      expect(result.attachments).toBe(3);
      expect(fetchedSections()).toEqual(["BODY.PEEK[1.2.1]", "BODY.PEEK[2]"]);
    });
    it("decodes transfer encodings and charsets", async () => {
      expect((await readOne(text(Buffer.from("héllo").toString("base64"), { encoding: "base64" }))).body).toBe("héllo");
      expect((await readOne(text("caf=C3=A9", { encoding: "quoted-printable" }))).body).toBe("café");
      expect((await readOne({ type: "text/plain", charset: "iso-8859-1", body: Buffer.from("café", "latin1") })).body).toBe("café");
    });
    it("gives an empty body for an empty message", async () => {
      await expect(readOne(text(""))).resolves.toMatchObject({ body: "", cut: false });
    });
    it("says when the message is gone or the mailbox changed", async () => {
      for (const id of ["7-4", "6-3", "7-0", "7-9999999999"]) await rejectsWith(source().read(account, id, signal()), GONE_MESSAGE, 400);
      expect(fetchedSections()).toEqual([]);
    });
    it("stops at 512 KiB in all", async () => {
      const half = "a".repeat(300 * 1024);
      const result = await readOne({ multipart: "mixed", parts: [text(half), text(half), text("LASTMARK")] });
      expect(result.cut).toBe(true);
      expect(Buffer.byteLength(result.body)).toBe(MAX_BODY_BYTES + 2);
      expect(result.body).not.toContain("LASTMARK");
      expect((await readOne(text("a".repeat(MAX_BODY_BYTES)))).cut).toBe(false);
      expect((await readOne(text("a".repeat(MAX_BODY_BYTES + 1)))).cut).toBe(true);
      // A structure that understates a part's size doesn't get past the limit.
      const lying = await readOne(text("a".repeat(MAX_BODY_BYTES + 100), { size: 10 }));
      expect(lying).toMatchObject({ cut: true });
      expect(lying.body).toHaveLength(MAX_BODY_BYTES);
    });
    it("stops at 10 parts and 20 levels", async () => {
      const many = await readOne({ multipart: "mixed", parts: Array.from({ length: 12 }, (_, i) => text(`p${i}`)) });
      expect(many.cut).toBe(true);
      expect(many.body.split("\n\n")).toHaveLength(10);
      let deep: FakePart = text("DEEPMARK");
      for (let i = 0; i < 22; i++) deep = { multipart: "mixed", parts: [deep] };
      await expect(readOne(deep)).resolves.toMatchObject({ body: "", cut: true });
    });
    it("asks no address in a message for anything (AC8)", async () => {
      let requests = 0;
      const web = createHttpServer((_q, res) => { requests++; res.end(); });
      await new Promise<void>((done) => web.listen(0, "127.0.0.1", done));
      const url = `http://127.0.0.1:${(web.address() as { port: number }).port}`;
      const result = await readOne({ type: "text/html", body: `<link rel=stylesheet href="${url}/c"><img src="${url}/p.gif"><a href="${url}/l">Order</a>` });
      await new Promise((done) => setTimeout(done, 200));
      web.close();
      expect(result.body).toBe("Order");
      expect(requests).toBe(0);
    });
  });

  describe("failures (AC9)", () => {
    it("gives up on a silent server within 9 seconds", { timeout: 15_000 }, async () => {
      fake.silent = true;
      const started = Date.now();
      await rejectsWith(source().check(account, signal()), TOO_SLOW_MESSAGE, 502);
      expect(Date.now() - started).toBeGreaterThan(7000);
      expect(Date.now() - started).toBeLessThan(9000);
      await expect.poll(() => fake.open()).toBe(0);
    });
    it.each(["LOGIN", "EXAMINE", "UID SEARCH", "UID FETCH"])("says unreachable when the connection drops at %s", async (command) => {
      fake.dropOn = command;
      await rejectsWith(source().search(account, q(), signal()), UNREACHABLE_MESSAGE, 502);
      await expect.poll(() => fake.open()).toBe(0);
    });
    it("says unreachable when nothing listens", async () => {
      const gone = fake.endpoints;
      await fake.close();
      await rejectsWith(createImapSource(gone).check(account, signal()), UNREACHABLE_MESSAGE, 502);
      fake = await startFakeImap();
    });
    it("keeps at most 3 connections an inbox, and closes them all on abort", async () => {
      fake.fetchDelay = 400;
      const imap = source();
      await Promise.all([1, 2, 3, 4].map(() => imap.search(account, q(), signal())));
      expect(fake.peakSessions()).toBe(3);
      fake.fetchDelay = 60_000;
      const controller = new AbortController();
      const all = [1, 2, 3, 4].map(() => rejectsWith(imap.search(account, q(), controller.signal), UNREACHABLE_MESSAGE, 502));
      await expect.poll(() => fake.open()).toBe(3);
      controller.abort();
      await Promise.all(all);
      await expect.poll(() => fake.open()).toBe(0);
    });
    it("does not connect when already aborted", async () => {
      await rejectsWith(source().check(account, AbortSignal.abort()), UNREACHABLE_MESSAGE, 502);
      expect(fake.peak()).toBe(0);
    });
  });
});
