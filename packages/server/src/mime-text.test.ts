import { createServer } from "node:http";
import { describe, expect, it, vi } from "vitest";
import { decodeBytes, htmlToPlain, MAX_HTML_TAGS, planBody, type MimeNode } from "./mime-text.ts";

const plain = (part?: string, more: Partial<MimeNode> = {}): MimeNode => ({ ...(part ? { part } : {}), type: "text/plain", size: 3, ...more });
const html = (part?: string, more: Partial<MimeNode> = {}): MimeNode => ({ ...plain(part, more), type: "text/html" });
const multi = (kind: string, childNodes: MimeNode[], part?: string): MimeNode => ({ ...(part ? { part } : {}), type: `multipart/${kind}`, childNodes });
const sections = (root: MimeNode) => planBody(root).parts.map((p) => p.section);

describe("planBody", () => {
  it("gives a single-part message section 1 with defaults", () => {
    expect(planBody({ type: "text/plain" })).toEqual({
      parts: [{ section: "1", html: false, charset: "us-ascii", encoding: "7bit", size: 0, fallback: null }],
      attachments: 0, cut: false,
    });
    expect(planBody(html(undefined, { encoding: "base64", parameters: { charset: "utf-8" }, size: 9 })).parts).toEqual([
      { section: "1", html: true, charset: "utf-8", encoding: "base64", size: 9, fallback: null },
    ]);
  });
  it("counts attachments and never plans them or an attached message", () => {
    const root = multi("mixed", [
      plain("1"),
      plain("2", { disposition: "attachment" }),
      { part: "3", type: "application/pdf", parameters: { name: "a.pdf" } },
      { part: "4", type: "message/rfc822", childNodes: [plain("4")] },
      { part: "5", type: "image/png", disposition: "inline", dispositionParameters: { filename: "logo.png" } },
      { part: "6", type: "text/calendar" },
      { part: "7", type: "application/octet-stream", disposition: "attachment" },
      html("8"),
    ]);
    expect(sections(root)).toEqual(["1", "8"]);
    expect(planBody(root).attachments).toBe(5);
  });
  it("uses the last HTML branch of an alternative, with the plain text to fall back on", () => {
    const result = planBody(multi("alternative", [plain("1"), html("2"), html("3")]));
    expect(result.parts.map((p) => p.section)).toEqual(["3"]);
    expect(result.parts[0]!.fallback).toMatchObject({ section: "1", html: false, fallback: null });
    expect(result.cut).toBe(false);
  });
  it("finds HTML nested in a branch, and takes the first plain branch without HTML", () => {
    const nested = planBody(multi("alternative", [plain("1"), multi("related", [html("2.1"), { part: "2.2", type: "image/png" }], "2")]));
    expect(nested.parts.map((p) => p.section)).toEqual(["2.1"]);
    expect(nested.parts[0]!.fallback?.section).toBe("1");
    expect(sections(multi("alternative", [{ part: "1", type: "text/calendar" }, plain("2"), plain("3")]))).toEqual(["2"]);
  });
  it("joins the parts of other multiparts in order", () => {
    expect(sections(multi("mixed", [plain("1"), multi("alternative", [plain("2.1"), html("2.2")], "2"), plain("3")]))).toEqual(["1", "2.2", "3"]);
  });
  it("takes at most 10 parts", () => {
    const result = planBody(multi("mixed", Array.from({ length: 12 }, (_, i) => plain(String(i + 1)))));
    expect(result.parts).toHaveLength(10);
    expect(result.cut).toBe(true);
    expect(planBody(multi("mixed", Array.from({ length: 10 }, (_, i) => plain(String(i + 1))))).cut).toBe(false);
  });
  it("says when parts of a nested multipart are left out", () => {
    const five = multi("mixed", [1, 2, 3, 4, 5].map((i) => plain(`1.${i}`)), "1");
    const eight = multi("mixed", [1, 2, 3, 4, 5, 6, 7, 8].map((i) => plain(`2.${i}`)), "2");
    const result = planBody(multi("mixed", [five, eight]));
    expect(result.parts).toHaveLength(10);
    expect(result.cut).toBe(true);
  });
  it("still counts attachments after the tenth part, and isn't cut by them", () => {
    const ten = Array.from({ length: 10 }, (_, i) => plain(String(i + 1)));
    const pdf: MimeNode = { part: "11", type: "application/pdf", disposition: "attachment" };
    expect(planBody(multi("mixed", [...ten, pdf]))).toMatchObject({ attachments: 1, cut: false });
    expect(planBody(multi("mixed", [...ten, pdf, plain("12")]))).toMatchObject({ attachments: 1, cut: true });
  });
  it("puts the fallback on the chosen branch's first HTML part", () => {
    const result = planBody(multi("alternative", [plain("1"), multi("mixed", [plain("2.1"), html("2.2")], "2")]));
    expect(result.parts.map((p) => [p.section, p.fallback?.section ?? null])).toEqual([["2.1", null], ["2.2", "1"]]);
  });
  it("counts attachments in the alternative branches it doesn't use", () => {
    const invite: MimeNode = { part: "3", type: "text/calendar", parameters: { name: "invite.ics" } };
    expect(planBody(multi("alternative", [plain("1"), html("2"), invite]))).toMatchObject({ attachments: 1, cut: false });
    const pdf: MimeNode = { part: "1.2", type: "application/pdf", disposition: "attachment" };
    const result = planBody(multi("alternative", [multi("mixed", [plain("1.1"), pdf], "1"), html("2")]));
    expect(result.parts.map((p) => p.section)).toEqual(["2"]);
    expect(result).toMatchObject({ attachments: 1, cut: false });
  });
  it("goes at most 20 levels deep", () => {
    const wrap = (levels: number) => {
      let node: MimeNode = plain("1");
      for (let i = 1; i < levels; i++) node = multi("mixed", [node]);
      return node;
    };
    expect(planBody(wrap(20))).toMatchObject({ cut: false, parts: [{ section: "1" }] });
    expect(planBody(wrap(21))).toMatchObject({ cut: true, parts: [] });
    expect(planBody(wrap(5000))).toMatchObject({ cut: true, parts: [] });
  });
});

describe("decodeBytes", () => {
  it("decodes base64 with line breaks and quoted-printable", () => {
    const encoded = Buffer.from("héllo wörld ".repeat(10)).toString("base64").replace(/.{20}/g, "$&\r\n");
    expect(decodeBytes(Buffer.from(encoded), "BASE64", "utf-8")).toBe("héllo wörld ".repeat(10));
    expect(decodeBytes(Buffer.from("caf=C3=a9 =\r\nau =  \nlait =3D = x"), "quoted-printable", "UTF-8")).toBe("café au lait = = x");
  });
  it("reads other charsets and falls back to UTF-8 on an unknown one", () => {
    expect(decodeBytes(Buffer.from([0x63, 0x61, 0x66, 0xe9]), "8bit", "iso-8859-1")).toBe("café");
    expect(decodeBytes(Buffer.from("=E9"), "quoted-printable", "windows-1252")).toBe("é");
    expect(decodeBytes(Buffer.from("né"), "7bit", "x-made-up")).toBe("né");
  });
  it("keeps an = that two hex digits don't follow directly", () => {
    expect(decodeBytes(Buffer.from("a = 41 b =\t41"), "quoted-printable", "utf-8")).toBe("a = 41 b =\t41");
    expect(decodeBytes(Buffer.from("a= \t\r\nb=41"), "quoted-printable", "utf-8")).toBe("abA");
  });
  it("never throws on cut or broken input", () => {
    expect(() => decodeBytes(Buffer.from("aGVsbG8gd2"), "base64", "utf-8")).not.toThrow();
    expect(decodeBytes(Buffer.from("ab=C"), "quoted-printable", "utf-8")).toBe("ab=C");
    expect(decodeBytes(Buffer.from([0x61, 0xc3]), "7bit", "utf-8")).toBe("a\ufffd");
  });
});

describe("htmlToPlain", () => {
  it("keeps the words and drops images, styles, scripts, links and the head", () => {
    const result = htmlToPlain(
      '<html><head><title>TITLEMARK</title><style>p{STYLEMARK}</style></head><body><h1>Harbor Books</h1>' +
      '<script>SCRIPTMARK()</script><img src="https://x.example/pixel.gif" alt="ALTMARK"><p><a href="https://x.example/HREFMARK">View order</a></p></body></html>',
    );
    expect(result.cut).toBe(false);
    expect(result.text).toContain("Harbor Books");
    expect(result.text).toContain("View order");
    expect(result.text).not.toMatch(/TITLEMARK|STYLEMARK|SCRIPTMARK|ALTMARK|HREFMARK|x\.example/);
  });
  it("keeps table cells apart and rows on their own lines", () => {
    const { text } = htmlToPlain("<table><tr><td>Total</td><td>$12.00</td></tr><tr><th>Tax</th><th>$1.00</th></tr></table>");
    expect(text.split("\n").map((l) => l.trim()).filter(Boolean)).toEqual(["Total $12.00", "Tax $1.00"]);
  });
  it("gives nothing for markup with no words", () => {
    expect(htmlToPlain('<div><img src="a.png"></div>')).toEqual({ text: "", cut: false });
  });
  it("says when nesting is too deep to keep", () => {
    const result = htmlToPlain("TOP " + "<div>".repeat(250) + "DEEPMARK" + "</div>".repeat(250));
    expect(result.cut).toBe(true);
    expect(result.text).toContain("TOP");
    expect(result.text).not.toMatch(/DEEPMARK|\uE000/);
    expect(htmlToPlain("<div>".repeat(100) + "x" + "</div>".repeat(100))).toEqual({ text: "x", cut: false });
    expect(htmlToPlain("<p>a\uE000b</p>")).toEqual({ text: "ab", cut: false });
  });
  it("leaves out tags past the limit", () => {
    const result = htmlToPlain("FIRST" + "<br>".repeat(MAX_HTML_TAGS) + "<p>LASTMARK</p>");
    expect(result.cut).toBe(true);
    expect(result.text).toContain("FIRST");
    expect(result.text).not.toContain("LASTMARK");
  });
  it.each([
    ["deep nesting", "<div>".repeat(105_000)],
    ["unclosed tags", "<span><b>x".repeat(52_000)],
    ["stray end tags", "<a>".repeat(87_000) + "</zz>".repeat(52_000)],
    ["nested tables", "<table><tr><td>".repeat(35_000)],
    ["only brackets", "<".repeat(512 * 1024)],
    ["an open attribute", '<a href="'.repeat(58_000)],
  ])("handles 512 KiB of %s in under 2 seconds, without printing", (_name, input) => {
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
    const started = performance.now();
    htmlToPlain(input);
    expect(performance.now() - started).toBeLessThan(2000);
    for (const spy of spies) { expect(spy).not.toHaveBeenCalled(); spy.mockRestore(); }
  });
  it("requests nothing from the addresses in it", async () => {
    let requests = 0;
    const server = createServer((_q, res) => { requests++; res.end(); });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    htmlToPlain(`<link rel="stylesheet" href="${url}/s.css"><img src="${url}/i.png"><iframe src="${url}/f"></iframe><a href="${url}/a">x</a><body background="${url}/b">`);
    await new Promise((done) => setTimeout(done, 200));
    server.close();
    expect(requests).toBe(0);
  });
});
