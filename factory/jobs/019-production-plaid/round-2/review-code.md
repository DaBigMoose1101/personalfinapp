VERDICT: PASS

`npm test` (type check included), run in the worktree: the first run had 1 failure, then four runs in a row passed
(117 files, 2660 tests). The failure was "Port 41389 is already in use" in `main.test.ts` ("serves sample data by
default"). It comes from the existing `freePort()` probe-then-close race, not from this diff.

## Required changes

None.

## Round 1 points

- Required change 1 (failed slot write counted twice): **fixed.** `recordSlot` in `packages/server/src/banks.ts` now
  assigns `this.slots = [...base, slot]` exactly once, between the read and the write. Two new tests in
  `banks.test.ts` use a config directory that can be read but not written. The first asserts `used` is 1 and that the
  next successful record stores 2 entries, so it would fail against the old code. Both are skipped when run as root.
- The round 1 suggestions were not taken, which is fine as none was required. `slotError` in `finishLink` is still `let`.

## Suggestions

- `packages/web/src/BanksSection.tsx`, `BanksSection`: `confirming` is still true after "Sign in again", so the warning
  block can reappear and take focus once the renewal ends. Setting it false there, as "Sync" does, would avoid that.
- `packages/server/src/main.test.ts`, `freePort()` (older code): retry on "already in use" to stop the occasional
  false failure.
