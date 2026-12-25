VERDICT: CHANGES

`npm test` in the worktree: exit 0, 113 files, 2466 tests passed. The problems below are not caught by any test.
Each fix needs a test that fails without it.

## Required changes

1. `packages/web/src/import-form.ts` (saveRequest, "Existing account" branch). A non-blank balance that doesn't parse
   ("12,34", "abc") is sent as `balanceCents: null`. The import succeeds, the stored balance stays old, and the user is
   not told. Step 5 of the function's own contract requires "Enter the balance as an amount, like 1234.56.".
   Fix: return that error when the text is non-blank and `balanceCents` gives null.

2. `packages/web/src/ImportSection.tsx` (import-section, `onTick`/`onFlip`). `onFlip` starts a missing edit as
   `{ ticked: true, flipped: false }`, so changing the money in/out select of a row that is unticked as
   "Already imported?" also ticks it. It is then imported as a double without the user ticking it.
   Fix: start from `{}` and toggle only `flipped` (`RowEdits` fields are already optional), so `ticked` keeps following
   `previewRows`.

3. `packages/web/src/ImportSection.tsx` (handleFileChange). `setResetKey((k) => k + 1)` runs on every file choice. That
   remounts the file input, so right after choosing a file it shows "No file chosen" and loses focus. The contract says
   the key changes on reset only.
   Fix: remove that line. The reset after a finished import already bumps the key.

4. `packages/web/src/import-form.ts` (useImportFile, `choose`). `choose(null)` returns before `++callCount.current` and
   leaves `loading` true. A PDF still being read then appears after the input was emptied. The contract says a result
   arriving after a later choose is ignored. Once item 3 is fixed, cancelling the file dialog reaches this path.
   Fix: increment the counter and set `loading` false before the null return (or call `clear()`).

5. `packages/shared/src/statement.ts` (parseStatementAmount). The `$` is removed from anywhere in the text before
   parsing: `"1$2.00"` reads as 1200 cents and `"5.00$"` is accepted (both run and confirmed). The spec allows `$` only
   before the number, on either side of a leading sign or "(", and "anything else" is null. A damaged cell becomes a
   plausible wrong amount.
   Fix: accept `$` only at the start or right after a leading sign or "(". Add `1$2.00` and `5.00$` to the reject list.
   The leftover no-op `betweenPart` check in the CR/DR block can go at the same time.

6. `packages/shared/src/statement.ts` (trailingMoney). Every separate "CR"/"DR" token is merged into the token before
   it, and one that is first after the date is dropped. `"01/05 DR SMITH DENTAL 50.00"` gives the description
   "SMITH DENTAL", and `"01/06 CR BARD 5.00"` gives "BARD" (run and confirmed). That description is also the merchant.
   Fix: join a CR/DR token only to a preceding money token, and otherwise keep it as text.

7. `packages/server/src/imports.ts` (removeImport, `newAccounts`). The filter drops every imported account with no
   remaining transaction, including ones this import never touched. An account can be in that state after a save that
   wrote `accounts.json` and then failed on a month file. The spec and contract say "their account(s)" only.
   Fix: drop an account only if its id is among `importTransactions`' `accountId`s. Delete the unused `remainingTxIds`.

## Suggestions

- `listImports` matches lowercase uuids only, while `z.uuid()` accepts uppercase. A hand-made request with an uppercase
  id gives an import the dashboard can't list or remove.
- `csvRows` can return dates before 1990, which the server rejects with a generic "Invalid input" for the whole save.
  Skipping such rows (line listed) would be clearer.
- `fullDates` needs a space after the comma ("Jan 5,2026" is missed), while `leadingDate` accepts it without one.
- `pageLines` carries an unused `_idx` field. `leadingDate` has a no-op `map(m => m)`.
- "Remove " in PastImports has a trailing space.
