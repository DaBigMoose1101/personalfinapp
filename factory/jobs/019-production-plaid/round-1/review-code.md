VERDICT: CHANGES

`npm test` run in the worktree: 117 files, 2658 tests passed (type check included).

## Required changes

1. `packages/server/src/banks.ts`, `recordSlot` (the `try`/`catch`): **a failed slot write counts the slot twice.**
   When the read succeeds but `writeDataFile` fails (disk full, config directory not writable), the `try` has already
   done `this.slots = [...base, slot]`, then the `catch` appends `slot` again. Reproduced with a readable, non-writable
   config directory (mode 0500): one connection gives `slots: { used: 2, limit: 10 }` instead of 1. The next successful
   record then writes the duplicate into the append-only slots file for good, so the count of Plaid's 10 slots stays
   wrong. This breaks the function's own contract ("in this.slots exactly once").
   Fix: build the new list once, e.g. keep `base = this.slots` in a local outside the `try`, replace it with `stored`
   when longer, and assign `this.slots = [...base, slot]` exactly once (before the write), with the `catch` only
   assigning it if the read failed.
   Also add a test where the read succeeds and the write fails, asserting `used` is 1 and that a later successful
   record stores exactly 2 entries. The present tests ("connects anyway when the slot can't be written", "writes the
   unrecorded slot with the next one") block the path with a directory, as far as I can tell from `block(SLOTS_FILE.name)`
   and the matching `rm(..., { recursive: true })`, so the read fails first and the write-failure path is never run.

## Suggestions

- `packages/web/src/BanksSection.tsx`, `BanksSection`: `confirming` stays true while the status is not `idle`. If the
  block is open and the user presses "Sign in again", it hides, then reappears by itself after the renewal and its
  heading takes focus. Setting `confirming` false on sign-in (as "Sync" does) would avoid that.
- `packages/web/src/App.tsx`, `emptyStateText`: could use `usesPlaid(dataSet)` instead of repeating the condition.
- `packages/server/src/banks.ts`, `finishLink`: `slotError` can be `const`.
