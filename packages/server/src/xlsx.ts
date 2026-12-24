// A table as an Excel file: one sheet in a ZIP of XML parts, written with node:zlib only.
import { crc32, deflateRawSync } from "node:zlib";
import { centsToDecimal, type Cell, type ColumnKind, type Table } from "@finapp/shared/export";

/** Excel's 1,048,576 rows less the header. */
export const MAX_XLSX_ROWS = 1_048_575;

/** The cellXfs indexes in STYLES_XML. */
const MONEY_STYLE = 1;
const DATE_STYLE = 2;
const HEADER_STYLE = 3;

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const OFFICE = "application/vnd.openxmlformats-officedocument";

const CONTENT_TYPES_XML = `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${OFFICE}.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${OFFICE}.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${OFFICE}.spreadsheetml.styles+xml"/></Types>`;

const ROOT_RELS_XML = `${XML_HEAD}<Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

const WORKBOOK_RELS_XML = `${XML_HEAD}<Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`;

/** numFmtId 4 is Excel's built-in "#,##0.00". */
const STYLES_XML = `${XML_HEAD}<styleSheet xmlns="${MAIN_NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

// FACTORY:BEGIN escape-xml
/**
 * Text safe inside XML 1.0 element content and double-quoted attributes. First every character
 * XML 1.0 forbids becomes one space: U+0000 to U+0008, U+000B, U+000C, U+000E to U+001F,
 * U+FFFE, U+FFFF and lone surrogates (a valid surrogate pair, such as an emoji, is kept; a
 * regular expression with the u flag and \p{Cs} matches only lone ones). Tab, "\n" and "\r" are
 * kept. Then "&" becomes "&amp;" (first), "<" "&lt;", ">" "&gt;" and '"' "&quot;".
 */
function escapeXml(text: string): string {
  // Replace forbidden characters with space, keeping valid surrogate pairs
  const result = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\p{Cs}]/gu, " ");

  // Escape XML special characters
  return result
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
// FACTORY:END escape-xml

// FACTORY:BEGIN column-letters
/** The letters of the column at 0-based `index`: 0 is "A", 25 "Z", 26 "AA", 27 "AB". */
function columnLetters(index: number): string {
  let result = "";
  let n = index;
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}
// FACTORY:END column-letters

// FACTORY:BEGIN excel-date
/**
 * The Excel serial number of a "YYYY-MM-DD" date: whole days since 1899-12-30, using Date.UTC
 * (never local time). "2026-12-24" is 46380 and "1900-03-01" is 61. null for a date before
 * "1900-03-01" (Excel's calendar is wrong there, so it is written as text).
 */
function excelDate(date: string): number | null {
  // Parse YYYY-MM-DD
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));

  // Excel's calendar is wrong before 1900-03-01, so return null for dates before that
  if (year < 1900 || (year === 1900 && month < 3)) {
    return null;
  }

  // Calculate days since 1899-12-30 using Date.UTC
  const excelEpoch = Date.UTC(1899, 11, 30); // 1899-12-30
  const targetDate = Date.UTC(year, month - 1, day);
  const diffMs = targetDate - excelEpoch;
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  return diffDays;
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
  if (value === null) {
    return "";
  }

  if (kind === "text") {
    return textCell(ref, value as string);
  }

  if (kind === "money") {
    return `<c r="${ref}" s="${MONEY_STYLE}"><v>${centsToDecimal(value as number)}</v></c>`;
  }

  if (kind === "date") {
    const serial = excelDate(value as string);
    if (serial === null) {
      return textCell(ref, value as string);
    }
    return `<c r="${ref}" s="${DATE_STYLE}"><v>${serial}</v></c>`;
  }

  // kind === "number"
  return `<c r="${ref}"><v>${value}</v></c>`;
}
// FACTORY:END cell-xml

/** An inline string cell, never a formula. `style` is a cellXfs index. */
function textCell(ref: string, value: string, style?: number): string {
  const attribute = style === undefined ? "" : ` s="${style}"`;
  return `<c r="${ref}" t="inlineStr"${attribute}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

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
  const parts: string[] = [];
  parts.push(XML_HEAD);
  parts.push(`<worksheet xmlns="${MAIN_NS}">`);

  // <cols> section
  parts.push("<cols>");
  for (let i = 0; i < table.columns.length; i++) {
    const col = table.columns[i]!;
    const width = col.kind === "text" ? 28 : 14;
    parts.push(`<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`);
  }
  parts.push("</cols>");

  // <sheetData> section
  parts.push("<sheetData>");

  // Header row (row 1)
  parts.push(`<row r="1">`);
  for (let i = 0; i < table.columns.length; i++) {
    const col = table.columns[i]!;
    const ref = columnLetters(i) + "1";
    parts.push(textCell(ref, col.name, HEADER_STYLE));
  }
  parts.push("</row>");

  // Data rows (rows 2, 3, ...)
  for (let rowIdx = 0; rowIdx < table.rows.length; rowIdx++) {
    const row = table.rows[rowIdx]!;
    const rowNum = rowIdx + 2;
    parts.push(`<row r="${rowNum}">`);
    for (let colIdx = 0; colIdx < row.length; colIdx++) {
      const col = table.columns[colIdx]!;
      const ref = columnLetters(colIdx) + rowNum;
      const cellXmlResult = cellXml(ref, row[colIdx]!, col.kind);
      if (cellXmlResult !== "") {
        parts.push(cellXmlResult);
      }
    }
    parts.push("</row>");
  }

  parts.push("</sheetData>");
  parts.push("</worksheet>");

  return parts.join("");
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
  const time = 0;
  const date = 0x0021; // 1980-01-01

  // First pass: build local file headers, compressed data, and central directory entries
  const allBuffers: Buffer[] = [];
  const centralDirEntries: Buffer[] = [];
  let offsetInLocal = 0;

  for (const part of parts) {
    const nameBuf = Buffer.from(part.name, "ascii");
    const compressed = deflateRawSync(part.data);
    const crc = crc32(part.data);

    // Local file header (30 bytes + name)
    const localHeader = Buffer.alloc(30 + nameBuf.length);
    let offset = 0;
    localHeader.writeUInt32LE(0x04034b50, offset); offset += 4; // signature
    localHeader.writeUInt16LE(20, offset); offset += 2; // version needed
    localHeader.writeUInt16LE(0, offset); offset += 2; // flags
    localHeader.writeUInt16LE(8, offset); offset += 2; // method (deflate)
    localHeader.writeUInt16LE(time, offset); offset += 2; // time
    localHeader.writeUInt16LE(date, offset); offset += 2; // date
    localHeader.writeUInt32LE(crc, offset); offset += 4; // crc32
    localHeader.writeUInt32LE(compressed.length, offset); offset += 4; // compressed size
    localHeader.writeUInt32LE(part.data.length, offset); offset += 4; // uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, offset); offset += 2; // name length
    localHeader.writeUInt16LE(0, offset); offset += 2; // extra field length
    localHeader.set(nameBuf, offset);

    // Push local header and then compressed data immediately
    allBuffers.push(localHeader);
    allBuffers.push(compressed);

    // Central directory entry (46 bytes + name)
    const entry = Buffer.alloc(46 + nameBuf.length);
    let off = 0;
    entry.writeUInt32LE(0x02014b50, off); off += 4; // signature
    entry.writeUInt16LE(20, off); off += 2; // version made by
    entry.writeUInt16LE(20, off); off += 2; // version needed
    entry.writeUInt16LE(0, off); off += 2; // flags
    entry.writeUInt16LE(8, off); off += 2; // method
    entry.writeUInt16LE(time, off); off += 2; // time
    entry.writeUInt16LE(date, off); off += 2; // date
    entry.writeUInt32LE(crc, off); off += 4; // crc32
    entry.writeUInt32LE(compressed.length, off); off += 4; // compressed size
    entry.writeUInt32LE(part.data.length, off); off += 4; // uncompressed size
    entry.writeUInt16LE(nameBuf.length, off); off += 2; // name length
    entry.writeUInt16LE(0, off); off += 2; // extra field length
    entry.writeUInt16LE(0, off); off += 2; // comment length
    entry.writeUInt16LE(0, off); off += 2; // disk number start
    entry.writeUInt16LE(0, off); off += 2; // internal file attributes
    entry.writeUInt32LE(0, off); off += 4; // external file attributes
    entry.writeUInt32LE(offsetInLocal, off); off += 4; // relative offset of local header
    entry.set(nameBuf, off);

    centralDirEntries.push(entry);

    // Update offset for next entry
    offsetInLocal += localHeader.length + compressed.length;
  }

  // End of central directory record (22 bytes)
  const centralDirSize = centralDirEntries.reduce((sum, e) => sum + e.length, 0);
  const centralDirectoryOffset = allBuffers.reduce((sum, b) => sum + b.length, 0);
  const endRecord = Buffer.alloc(22);
  let eoff = 0;
  endRecord.writeUInt32LE(0x06054b50, eoff); eoff += 4; // signature
  endRecord.writeUInt16LE(0, eoff); eoff += 2; // disk number
  endRecord.writeUInt16LE(0, eoff); eoff += 2; // disk with central directory
  endRecord.writeUInt16LE(parts.length, eoff); eoff += 2; // entries on this disk
  endRecord.writeUInt16LE(parts.length, eoff); eoff += 2; // total entries
  endRecord.writeUInt32LE(centralDirSize, eoff); eoff += 4; // central directory size
  endRecord.writeUInt32LE(centralDirectoryOffset, eoff); eoff += 4; // central directory offset
  endRecord.writeUInt16LE(0, eoff); eoff += 2; // comment length

  // Combine everything
  allBuffers.push(...centralDirEntries, endRecord);
  return Buffer.concat(allBuffers);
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
  // Check row limit first
  if (table.rows.length > MAX_XLSX_ROWS) {
    throw new RangeError("Too many rows for Excel");
  }

  const escapedSheetName = escapeXml(sheetName);

  // Build parts in order
  const workbookXml = XML_HEAD + `<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheets><sheet name="${escapedSheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const parts = [
    { name: "[Content_Types].xml", data: Buffer.from(CONTENT_TYPES_XML, "utf-8") },
    { name: "_rels/.rels", data: Buffer.from(ROOT_RELS_XML, "utf-8") },
    { name: "xl/workbook.xml", data: Buffer.from(workbookXml, "utf-8") },
    { name: "xl/_rels/workbook.xml.rels", data: Buffer.from(WORKBOOK_RELS_XML, "utf-8") },
    { name: "xl/styles.xml", data: Buffer.from(STYLES_XML, "utf-8") },
    { name: "xl/worksheets/sheet1.xml", data: Buffer.from(sheetXml(table), "utf-8") },
  ];

  return zipArchive(parts);
}
// FACTORY:END to-xlsx
