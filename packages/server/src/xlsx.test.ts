// @vitest-environment jsdom
// Spec 016, AC5 and AC6: the Excel writer, read back through the ZIP's central directory.
import { crc32, inflateRawSync } from "node:zlib";
import { exportTable, type Table } from "@finapp/shared/export";
import { describe, expect, it } from "vitest";
import { toXlsx } from "./xlsx.ts";

function unzip(bytes: Buffer): Map<string, string> {
  const end = bytes.length - 22;
  expect(bytes.readUInt32LE(end)).toBe(0x06054b50);
  const count = bytes.readUInt16LE(end + 10);
  expect(bytes.readUInt16LE(end + 8)).toBe(count);
  let at = bytes.readUInt32LE(end + 16);
  expect(at + bytes.readUInt32LE(end + 12)).toBe(end);
  const parts = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    expect(bytes.readUInt32LE(at)).toBe(0x02014b50);
    const method = bytes.readUInt16LE(at + 10);
    const time = bytes.readUInt16LE(at + 12);
    const date = bytes.readUInt16LE(at + 14);
    const crc = bytes.readUInt32LE(at + 16);
    const packed = bytes.readUInt32LE(at + 20);
    const size = bytes.readUInt32LE(at + 24);
    const nameLength = bytes.readUInt16LE(at + 28);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.toString("utf8", at + 46, at + 46 + nameLength);
    expect([method, time, date]).toEqual([8, 0, 0x21]);
    expect(bytes.readUInt32LE(local)).toBe(0x04034b50);
    expect(bytes.readUInt16LE(local + 8)).toBe(8);
    expect(bytes.readUInt16LE(local + 10)).toBe(0);
    expect(bytes.readUInt16LE(local + 12)).toBe(0x21);
    expect(bytes.readUInt32LE(local + 14)).toBe(crc);
    expect(bytes.readUInt32LE(local + 18)).toBe(packed);
    expect(bytes.readUInt32LE(local + 22)).toBe(size);
    expect(bytes.toString("utf8", local + 30, local + 30 + bytes.readUInt16LE(local + 26))).toBe(name);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = inflateRawSync(bytes.subarray(start, start + packed));
    expect(data.length).toBe(size);
    expect(crc32(data)).toBe(crc);
    parts.set(name, data.toString("utf8"));
    at += 46 + nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return parts;
}

function xml(parts: Map<string, string>, name: string): Document {
  const text = parts.get(name);
  expect(text, name).toBeDefined();
  const doc = new DOMParser().parseFromString(text!, "application/xml");
  expect(doc.getElementsByTagName("parsererror"), name).toHaveLength(0);
  return doc;
}

const all = (doc: Document | Element, tag: string) => [...doc.getElementsByTagName(tag)];

const table: Table = {
  columns: [{ name: "Name", kind: "text" }, { name: "Amount", kind: "money" }, { name: "When", kind: "date" }, { name: "Rate", kind: "number" }],
  rows: [
    ["=1+1", -123456, "2026-12-24", 22.99],
    ['<b>&"', 0, "1900-02-28", null],
    ["a\u0001b\ud800c\ufffed 😀", null, "1900-03-01", 0],
  ],
};

function sheet(t: Table = table) {
  const parts = unzip(toXlsx(t, "transactions"));
  const doc = xml(parts, "xl/worksheets/sheet1.xml");
  const cell = (ref: string) => all(doc, "c").find((c) => c.getAttribute("r") === ref);
  return { parts, doc, cell };
}

/** The number format of a cell's style, and whether its font is bold. */
function style(parts: Map<string, string>, cell: Element) {
  const styles = xml(parts, "xl/styles.xml");
  const xf = all(all(styles, "cellXfs")[0]!, "xf")[Number(cell.getAttribute("s") ?? 0)]!;
  const id = xf.getAttribute("numFmtId")!;
  const custom = all(styles, "numFmt").find((f) => f.getAttribute("numFmtId") === id)?.getAttribute("formatCode");
  const font = all(all(styles, "fonts")[0]!, "font")[Number(xf.getAttribute("fontId"))]!;
  return { format: custom ?? (id === "4" ? "#,##0.00" : id), bold: all(font, "b").length === 1 };
}

describe("toXlsx", () => {
  it("has the six parts, all XML, and one sheet of the given name", () => {
    const { parts } = sheet();
    const names = ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml"];
    expect([...parts.keys()]).toEqual(names);
    for (const name of names) xml(parts, name);
    const sheets = all(xml(parts, "xl/workbook.xml"), "sheet");
    expect(sheets.map((s) => s.getAttribute("name"))).toEqual(["transactions"]);
  });

  it("has a bold header and column widths", () => {
    const { parts, doc, cell } = sheet();
    expect(["A1", "B1", "C1", "D1"].map((r) => cell(r)!.textContent)).toEqual(["Name", "Amount", "When", "Rate"]);
    expect(style(parts, cell("A1")!).bold).toBe(true);
    expect(style(parts, cell("A2")!).bold).toBe(false);
    expect(all(doc, "col").map((c) => [c.getAttribute("min"), c.getAttribute("max"), c.getAttribute("width")]))
      .toEqual([["1", "1", "28"], ["2", "2", "14"], ["3", "3", "14"], ["4", "4", "14"]]);
    expect(all(doc, "row").map((r) => r.getAttribute("r"))).toEqual(["1", "2", "3", "4"]);
  });

  it("writes text as inline strings, never formulas", () => {
    const { parts, cell } = sheet();
    expect(cell("A2")!.getAttribute("t")).toBe("inlineStr");
    expect(cell("A2")!.textContent).toBe("=1+1");
    expect(all(cell("A2")!, "t")[0]!.getAttribute("xml:space")).toBe("preserve");
    expect(parts.get("xl/worksheets/sheet1.xml")).not.toMatch(/<f[ >/]/);
    expect(parts.get("xl/worksheets/sheet1.xml")).toContain("&lt;b&gt;&amp;&quot;");
    expect(cell("A3")!.textContent).toBe('<b>&"');
  });

  it("replaces characters XML forbids and lone surrogates with spaces", () => {
    expect(sheet().cell("A4")!.textContent).toBe("a b c d 😀");
  });

  it("writes money, dates, numbers and nulls", () => {
    const { parts, cell } = sheet();
    expect(cell("B2")!.getAttribute("t")).toBeNull();
    expect(cell("B2")!.textContent).toBe("-1234.56");
    expect(style(parts, cell("B2")!).format).toBe("#,##0.00");
    expect(cell("B3")!.textContent).toBe("0.00");
    expect(cell("C2")!.textContent).toBe("46380");
    expect(style(parts, cell("C2")!).format).toBe("yyyy-mm-dd");
    expect(cell("C3")!.getAttribute("t")).toBe("inlineStr");
    expect(cell("C3")!.textContent).toBe("1900-02-28");
    expect(cell("C4")!.textContent).toBe("61");
    expect(cell("D2")!.textContent).toBe("22.99");
    expect(cell("D2")!.getAttribute("s")).toBeNull();
    expect(cell("D4")!.textContent).toBe("0");
    expect(cell("D3")).toBeUndefined();
    expect(cell("B4")).toBeUndefined();
  });

  it("letters columns past Z", () => {
    const columns = Array.from({ length: 28 }, (_, i) => ({ name: `c${i}`, kind: "text" as const }));
    const { cell } = sheet({ columns, rows: [] });
    expect([cell("Z1")!.textContent, cell("AA1")!.textContent, cell("AB1")!.textContent]).toEqual(["c25", "c26", "c27"]);
  });

  it("gives equal bytes for equal tables", () => {
    const first = toXlsx(table, "goals");
    expect(toXlsx(structuredClone(table), "goals").equals(first)).toBe(true);
  });

  it("refuses more rows than Excel holds", () => {
    const rows = new Array<string[]>(1_048_576).fill(["x"]);
    const make = () => toXlsx({ columns: [{ name: "A", kind: "text" }], rows }, "transactions");
    expect(make).toThrow(RangeError);
    expect(make).toThrow("Too many rows for Excel");
  });

  it("masks long numbers from a description", () => {
    const masked = exportTable({
      data: {
        accounts: [], labels: {},
        transactions: [{ id: "t", accountId: "a", date: "2026-01-01", amountCents: -1, description: "PAY 123456789012", merchant: null, pending: false, pendingTransactionId: null }],
      },
      debts: [], budgets: {}, goals: {}, rules: {},
    }, "transactions");
    const text = sheet(masked).parts.get("xl/worksheets/sheet1.xml")!;
    expect(text).toContain("PAY [number]");
    expect(text).not.toContain("123456789012");
  });
});
