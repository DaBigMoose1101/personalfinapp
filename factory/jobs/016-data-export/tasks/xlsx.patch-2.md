target: packages/server/src/xlsx.ts
markers: zip-archive

## Current code

```ts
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
  allBuffers.push(endRecord);
  return Buffer.concat(allBuffers);
}
// FACTORY:END zip-archive
```

## Output

```
vitest: at + centralDirectorySize must equal the end record's position: expected 2338 to be 1954
```

## Diagnosis and fixes
1. The central directory entries are collected in centralDirEntries but never added to the output. Change `allBuffers.push(endRecord);` to `allBuffers.push(...centralDirEntries, endRecord);`. Change nothing else.

## Context
None needed.

## Tests
packages/server/src/xlsx.test.ts

## Constraints
No new functions or imports.
