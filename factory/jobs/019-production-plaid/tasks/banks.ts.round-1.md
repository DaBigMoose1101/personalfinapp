target: packages/server/src/banks.ts
markers: record-slot

Your context is small: do NOT read banks.ts or banks.test.ts. Everything needed is below; call write_function right away.

## Functions (current code)
```ts
  // FACTORY:BEGIN record-slot
  /**
   * Records that one slot was used. Never rejects. Resolves true when there is nothing to record
   * (this.slotsFile null) or the write succeeded, else false.
   * slot = { usedAt: this.now().toISOString(), institution }. In a try:
   * stored = await readDataFile(this.configDir, this.slotsFile); base = stored when
   * stored.length >= this.slots.length, else this.slots (so the file is only ever appended to);
   * this.slots = [...base, slot]; await writeDataFile(this.configDir, this.slotsFile, this.slots).
   * If the read fails, write nothing (a damaged file is never overwritten). On any failure the
   * slot must still be in this.slots exactly once, so it is counted in memory; resolve false.
   */
  private async recordSlot(institution: string): Promise<boolean> {
    if (!this.slotsFile) {
      return true;
    }
    const slot = { usedAt: this.now().toISOString(), institution };
    try {
      const stored = await readDataFile(this.configDir, this.slotsFile);
      const base = stored.length >= this.slots.length ? stored : this.slots;
      this.slots = [...base, slot];
      await writeDataFile(this.configDir, this.slotsFile, this.slots);
      return true;
    } catch {
      this.slots = [...this.slots, slot];
      return false;
    }
  }
  // FACTORY:END record-slot
```

## Test output
"counts a slot once when only its write fails": expected 2 to be 1 (this.slots has the new slot twice).

## Diagnosis
When the read succeeds and writeDataFile fails, the try has already set this.slots = [...base, slot], and the catch appends slot again.

## Fixes
1. Before the try, `let base = this.slots`.
2. In a try that holds only the read: stored = await readDataFile(...); if stored.length >= base.length, base = stored. Remember whether the read failed.
3. Assign this.slots = [...base, slot] exactly once, after that and before the write.
4. If the read failed, return false without writing. Otherwise write this.slots in its own try: true on success, false on failure.

## Context
Fields: this.slotsFile: DataFile<PlaidSlot[]> | null; this.slots: PlaidSlot[]; this.configDir: string; this.now(): Date. readDataFile and writeDataFile are imported.

## Tests
packages/server/src/banks.test.ts (describe connection slots)

## Constraints
- No new functions or imports. Keep the signature. Never rejects.
