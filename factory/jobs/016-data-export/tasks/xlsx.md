target: packages/server/src/xlsx.ts
markers: escape-xml, column-letters, excel-date, cell-xml, sheet-xml, zip-archive, to-xlsx

## Functions

```ts
// FACTORY:BEGIN escape-xml
/**
 * Text safe inside XML 1.0 element content and double-quoted attributes. First every character
 * XML 1.0 forbids becomes one space: U+0000 to U+0008, U+000B, U+000C, U+000E to U+001F,
 * U+FFFE, U+FFFF and lone surrogates (a valid surrogate pair, such as an emoji, is kept; a
 * regular expression with the u flag and \p{Cs} matches only lone ones). Tab, "\n" and "\r" are
 * kept. Then "&" becomes "&amp;" (first), "<" "&lt;", ">" "&gt;" and '"' "&quot;".
 */
function escapeXml(text: string): string {
  throw new Error("not implemented");
}
// FACTORY:END escape-xml

// FACTORY:BEGIN column-letters
/** The letters of the column at 0-based `index`: 0 is "A", 25 "Z", 26 "AA", 27 "AB". */
function columnLetters(index: number): string {
  throw new Error("not implemented");
}
// FACTORY:END column-letters

// FACTORY:BEGIN excel-date
/**
 * The Excel serial number of a "YYYY-MM-DD" date: whole days since 1899-12-30, using Date.UTC
 * (never local time). "2026-12-24" is 46380 and "1900-03-01" is 61. null for a date before
 * "1900-03-01" (Excel's calendar is wrong there, so it is written as text).
 */
function excelDate(date: string): number | null {
  throw new Error("not implemented");
}
// FACTORY:END excel-date

// FACTORY:BEGIN cell-xml
/**
 * The XML of one data cell at `ref` (such as "B2"). A null value gives "" (no cell). Otherwise:
 * - "text": textCell(ref, value);
 * - "money": <c r="B2" s="1"><v>-1234.56</v></c>, s=MONEY_STYLE, the value centsToDecimal(value);
 * - "date": <c r="B2" s="2"><v>46380</v></c>, s=DATE_STYLE, the value excelDate(value); if that is
 *   null, textCell(ref, value) instead;
 * - "number": <c r="B2"><v>22.99</v></c>.
 * Never writes an <f> element.
 */
function cellXml(ref: string, value: Cell, kind: ColumnKind): string {
  throw new Error("not implemented");
}
// FACTORY:END cell-xml

// FACTORY:BEGIN sheet-xml
/**
 * xl/worksheets/sheet1.xml:
 * XML_HEAD + <worksheet xmlns="MAIN_NS"><cols>…</cols><sheetData>…</sheetData></worksheet>.
 * <cols> has one <col min="n" max="n" width="W" customWidth="1"/> per column (n from 1), W 28
 * for a "text" column and 14 for the others. <sheetData> has <row r="1"> with one
 * textCell(ref, name, HEADER_STYLE) per column, then <row r="2">, "3", … per table row with
 * cellXml(ref, value, column kind) per column. ref is columnLetters(column index) + row number.
 * No <f> element anywhere. Join an array of strings rather than adding to one string repeatedly.
 */
function sheetXml(table: Table): string {
  throw new Error("not implemented");
}
// FACTORY:END sheet-xml

// FACTORY:BEGIN zip-archive
/**
 * A ZIP file holding `parts` in order, each deflated (method 8, deflateRawSync), with crc32 of
 * the uncompressed bytes. All numbers little endian. Names are ASCII. Every entry has time 0 and
 * date 0x0021 (1980-01-01), so equal parts give equal bytes.
 * Per part, a local file header then the name then the compressed data:
 *   u32 0x04034b50, u16 version 20, u16 flags 0, u16 method 8, u16 time, u16 date, u32 crc,
 *   u32 compressed size, u32 size, u16 name length, u16 extra length 0.  (30 bytes)
 * Then the central directory, per part:
 *   u32 0x02014b50, u16 version made by 20, u16 version needed 20, u16 flags 0, u16 method 8,
 *   u16 time, u16 date, u32 crc, u32 compressed size, u32 size, u16 name length, u16 extra 0,
 *   u16 comment 0, u16 disk 0, u16 internal attributes 0, u32 external attributes 0,
 *   u32 offset of the local header.  (46 bytes, then the name)
 * Then the end record:
 *   u32 0x06054b50, u16 disk 0, u16 directory disk 0, u16 entries on disk, u16 entries,
 *   u32 central directory size, u32 central directory offset, u16 comment length 0.  (22 bytes)
 */
function zipArchive(parts: { name: string; data: Buffer }[]): Buffer {
  throw new Error("not implemented");
}
// FACTORY:END zip-archive

// FACTORY:BEGIN to-xlsx
/**
 * The table as the bytes of an .xlsx file with one sheet named `sheetName` (escaped with
 * escapeXml). First: if table.rows.length > MAX_XLSX_ROWS, throw
 * RangeError("Too many rows for Excel") before building anything. Then zipArchive of, in order,
 * these parts as UTF-8 Buffers: "[Content_Types].xml" (CONTENT_TYPES_XML), "_rels/.rels"
 * (ROOT_RELS_XML), "xl/workbook.xml", "xl/_rels/workbook.xml.rels" (WORKBOOK_RELS_XML),
 * "xl/styles.xml" (STYLES_XML), "xl/worksheets/sheet1.xml" (sheetXml(table)).
 * xl/workbook.xml is XML_HEAD + <workbook xmlns="MAIN_NS" xmlns:r="REL_NS"><sheets>
 * <sheet name="…" sheetId="1" r:id="rId1"/></sheets></workbook>, with no line breaks or spaces
 * between the elements.
 */
export function toXlsx(table: Table, sheetName: string): Buffer {
  throw new Error("not implemented");
}
// FACTORY:END to-xlsx
```

## Context
- Read the constants at the top of packages/server/src/xlsx.ts and textCell (already written).
- Table, Cell, ColumnKind and centsToDecimal: packages/shared/src/export.ts.
- `crc32(buffer)` and `deflateRawSync(buffer)` come from node:zlib (already imported).

## Tests
packages/server/src/xlsx.test.ts (tests toXlsx only; it unzips through the central directory).

## Constraints
- Replace only the bodies of the marked functions. Keep signatures and doc comments. No new top-level functions, no new imports (those needed are already there). Inner arrow functions are fine.
- TypeScript strict with noUncheckedIndexedAccess and erasableSyntaxOnly. ESM.
- Never write an <f> element. Check the row limit before doing any other work in toXlsx.
