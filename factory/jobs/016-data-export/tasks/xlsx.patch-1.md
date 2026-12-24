target: packages/server/src/xlsx.ts
markers: escape-xml, excel-date, zip-archive

## Current code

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
  const forbidden =
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\udc00-\udcff\ud800-\udbff\uFFFE\uFFFF]/;

  // First pass: replace forbidden characters with space, keeping valid surrogate pairs
  let result = "";
  let i = 0;
  while (i < text.length) {
    const code = text.charCodeAt(i);
    let shouldReplace = false;

    if (code >= 0xD800 && code <= 0xDBFF) {
      // High surrogate
      if (i + 1 < text.length) {
        const nextCode = text.charCodeAt(i + 1);
        if (nextCode >= 0xDC00 && nextCode <= 0xDFFF) {
          // Valid surrogate pair - keep both
          result += text[i] + text[i + 1];
          i += 2;
          continue;
        }
      }
      // Lone high surrogate
      shouldReplace = true;
    } else if (code >= 0xDC00 && code <= 0xDFFF) {
      // Lone low surrogate (previous was not a high surrogate)
      shouldReplace = true;
    } else if ((code >= 0x0000 && code <= 0x0008) || code === 0x000b || code === 0x000c || (code >= 0x000e && code <= 0x001f) || code === 0xfffe || code === 0xffff) {
      shouldReplace = true;
    }

    if (shouldReplace) {
      result += " ";
      i += 1;
    } else {
      result += text[i];
      i += 1;
    }
  }

  // Second pass: escape XML special characters
  return result
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
// FACTORY:END escape-xml
// FACTORY:BEGIN excel-date
/**
 * The Excel serial number of a "YYYY-MM-DD" date: whole days since 1899-12-30, using Date.UTC
 * (never local time). "2026-12-24" is 46380 and "1900-03-01" is 61. null for a date before
 * "1900-03-01" (Excel's calendar is wrong there, so it is written as text).
 */
function excelDate(date: string): number | null {
  // Parse YYYY-MM-DD
  const [yearStr, monthStr, dayStr] = date.split("-");
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);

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

  // First pass: build local file headers and collect compressed data
  const localHeaders: Buffer[] = [];
  const compressedData: { name: string; data: Buffer; crc: number; compressedSize: number; size: number }[] = [];

  for (const part of parts) {
    const nameBuf = Buffer.from(part.name, "ascii");
    const compressed = deflateRawSync(part.data);
    const crc = crc32(part.data);

    // Local file header (30 bytes)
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

    localHeaders.push(localHeader);
    compressedData.push({
      name: part.name,
      data: compressed,
      crc,
      compressedSize: compressed.length,
      size: part.data.length,
    });
  }

  // Calculate offset of central directory (after all local headers and their data)
  let centralDirectoryOffset = 0;
  for (const hd of localHeaders) {
    centralDirectoryOffset += hd.length;
  }
  for (const cd of compressedData) {
    centralDirectoryOffset += cd.data.length;
  }

  // Second pass: build central directory entries
  const centralDirEntries: Buffer[] = [];
  let offsetInLocal = 0;

  for (let i = 0; i < compressedData.length; i++) {
    const cd = compressedData[i]!;
    const nameBuf = Buffer.from(cd.name, "ascii");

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
    entry.writeUInt32LE(cd.crc, off); off += 4; // crc32
    entry.writeUInt32LE(cd.compressedSize, off); off += 4; // compressed size
    entry.writeUInt32LE(cd.size, off); off += 4; // uncompressed size
    entry.writeUInt16LE(nameBuf.length, off); off += 2; // name length
    entry.writeUInt16LE(0, off); off += 2; // extra field length
    entry.writeUInt16LE(0, off); off += 2; // comment length
    entry.writeUInt16LE(0, off); off += 2; // disk number start
    entry.writeUInt16LE(0, off); off += 2; // internal file attributes
    entry.writeUInt32LE(0, off); off += 4; // external file attributes
    entry.writeUInt32LE(offsetInLocal, off); off += 4; // relative offset of local header
    entry.set(nameBuf, off);

    centralDirEntries.push(entry);
    offsetInLocal += localHeaders[i]!.length + cd.data.length;
  }

  // End of central directory record (22 bytes)
  const centralDirSize = centralDirEntries.reduce((sum, e) => sum + e.length, 0);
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
  const totalSize = localHeaders.reduce((s, h) => s + h.length, 0) +
    compressedData.reduce((s, d) => s + d.data.length, 0) +
    centralDirEntries.reduce((s, e) => s + e.length, 0) +
    22;

  const result = Buffer.alloc(totalSize);
  let pos = 0;

  for (const hd of localHeaders) {
    hd.copy(result, pos);
    pos += hd.length;
  }

  for (const cd of compressedData) {
    cd.data.copy(result, pos);
    pos += cd.data.length;
  }

  for (const entry of centralDirEntries) {
    entry.copy(result, pos);
    pos += entry.length;
  }

  endRecord.copy(result, pos);

  return result;
}
// FACTORY:END zip-archive
```

## Output

```
vitest: 7 of 9 fail. Error: invalid stored block lengths  (unzip: inflateRawSync(bytes.subarray(start, start + packed)) where start is right after the entry's local header)
tsc: xlsx.ts(53,21) and (53,31): error TS2532: Object is possibly 'undefined'.   (result += text[i] + text[i + 1])
tsc: xlsx.ts(107,25), (108,26), (109,24): error TS2345: 'string | undefined' is not assignable to 'string'.   (parseInt(yearStr / monthStr / dayStr))
```

## Diagnosis and fixes
1. zip-archive: the archive is laid out wrong. All local headers are written first and all data after them. A ZIP needs each local header+name immediately followed by that entry's compressed data: header0, data0, header1, data1, ... then the central directory, then the end record. Simplest: collect one list of Buffers, push header then data per part, keep a running `offset` (the entry's local header offset goes in its central entry), and finish with Buffer.concat.
2. escape-xml: fix the type error and simplify: delete the unused `forbidden` regex and the loop, use `text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\p{Cs}]/gu, " ")` (with the u flag, \p{Cs} matches only lone surrogates), then the four escapes as now.
3. excel-date: fix the type errors, for example `const year = Number(date.slice(0, 4)); const month = Number(date.slice(5, 7)); const day = Number(date.slice(8, 10));`.

## Context
Constants at the top of packages/server/src/xlsx.ts.

## Tests
packages/server/src/xlsx.test.ts

## Constraints
No new top-level functions or imports. Keep signatures and doc comments. Write the functions directly, without long planning.
