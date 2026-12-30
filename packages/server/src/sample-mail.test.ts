import { describe, expect, it } from "vitest";
import { EmailError, GONE_MESSAGE, type MailQuery } from "./mail-source.ts";
import { createSampleSource, SAMPLE_ACCOUNT, SAMPLE_MESSAGES, sampleBodies } from "./sample-mail.ts";

const signal = new AbortController().signal;
const q = (more: Partial<MailQuery> = {}): MailQuery => ({ limit: 20, offset: 0, ...more });
const source = createSampleSource(async () => "2026-03-31");
const ids = async (more: Partial<MailQuery>) => (await source.search(SAMPLE_ACCOUNT, q(more), signal)).messages.map((m) => m.messageId);

describe("sampleBodies", () => {
  it("dates the messages back from the day given and turns HTML into text", () => {
    const all = sampleBodies("2026-03-31");
    expect(all).toHaveLength(SAMPLE_MESSAGES.length);
    expect(all[9]).toMatchObject({ messageId: "1-10", receivedAt: "2026-03-30T12:00:00.000Z", cut: false, attachments: 0 });
    expect(all[0]!.receivedAt).toBe("2026-02-18T12:00:00.000Z");
    expect(all[2]!.body).toContain("Order total $22.99");
    expect(all[2]!.body).not.toMatch(/<|pixel|https/);
  });
});

describe("createSampleSource", () => {
  it("checks without doing anything", async () => {
    await expect(source.check(SAMPLE_ACCOUNT, signal)).resolves.toBeUndefined();
  });
  it("searches newest first, without bodies, and pages", async () => {
    const page = await source.search(SAMPLE_ACCOUNT, q({ limit: 3 }), signal);
    expect(page.total).toBe(10);
    expect(page.messages.map((m) => m.messageId)).toEqual(["1-10", "1-9", "1-8"]);
    expect(Object.keys(page.messages[0]!).sort()).toEqual(["attachments", "messageId", "receivedAt", "senderAddress", "senderName", "subject"]);
    expect(await ids({ offset: 9 })).toEqual(["1-1"]);
    expect(await ids({ offset: 50 })).toEqual([]);
  });
  it("filters like IMAP, ignoring case", async () => {
    expect(await ids({ sender: "HARBOR" })).toEqual(["1-9", "1-3"]);
    expect(await ids({ text: "refunded" })).toEqual(["1-6"]);
    expect(await ids({ text: "quiet tide" })).toEqual(["1-3"]);
    expect(await ids({ text: "EUR 22.50", sender: "papierladen" })).toEqual(["1-7"]);
    expect(await ids({ from: "2026-03-28", to: "2026-03-28" })).toEqual(["1-9"]);
    expect(await ids({ text: "no such thing" })).toEqual([]);
  });
  it("reads a message, and says when it is gone", async () => {
    await expect(source.read(SAMPLE_ACCOUNT, "1-8", signal)).resolves.toMatchObject({ subject: "Your receipt", cut: false, body: expect.stringContaining("Latte $5.25") });
    const error = await source.read(SAMPLE_ACCOUNT, "1-99", signal).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EmailError);
    expect(error).toMatchObject({ message: GONE_MESSAGE, status: 400 });
  });
  it("uses today when there is no sample date", async () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const newest of [async () => null, async () => Promise.reject(new Error("x"))]) {
      const page = await createSampleSource(newest).search(SAMPLE_ACCOUNT, q({ limit: 1 }), signal);
      expect(page.messages[0]!.receivedAt <= `${today}T12:00:00.000Z`).toBe(true);
      expect(Date.now() - Date.parse(page.messages[0]!.receivedAt)).toBeLessThan(3 * 86_400_000);
    }
  });
});
