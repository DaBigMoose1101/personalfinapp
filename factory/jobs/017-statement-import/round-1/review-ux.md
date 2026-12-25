VERDICT: CHANGES

The main path (choose a file, check the preview, import, see past imports) is clear. Three problems below. Found by reading the code; nothing was run in a browser.

## Required changes

1. `packages/web/src/import-form.ts:324-326` (`saveRequest`): for an existing account, a balance that can't be read (`1,23`, `1.234`, `abc`) becomes `balanceCents: null`. The import goes ahead, the form says "Imported n transactions.", and the old balance is kept without a word, so the user thinks they updated it. Fix: if the trimmed balance is not blank and `balanceCents` returns null, return `{ error: "Enter the balance as an amount, like 1234.56." }`, as for a new account (the function's own rule 5). Add a test.

2. `packages/web/src/ImportSection.tsx:300-308` and `538-542` (`PastImports`, `onRemove`): one click or Enter on "Remove" permanently deletes up to 5,000 transactions, their labels and possibly the account. There is no confirmation or undo. The statement file isn't kept, and re-importing doesn't restore labels. The general note above the list doesn't stop a mis-click. Fix: a two-step inline confirm. "Remove" shows text such as "Remove 42 transactions and their labels?" with "Remove" and "Cancel" buttons. Move focus to the confirm or Cancel button, and back to "Remove" on cancel.

3. `packages/web/src/import-form.ts:107-113` (`doPdf`; the size check at 86 covers CSV only): a PDF over 10 MiB is uploaded and the user sees just "Request too large" (the server's 413 text), which doesn't say which limit was hit or what to do. Fix: check `f.size` before `loadPdfLines` and show something like "That file is over 10 MB. Download a shorter date range, or use CSV." without making a request. The CSV message would benefit from the same next step.

## Suggestions

- `ImportSection.tsx:57`: changing the account keeps the typed balance. It can then apply to another account, with the sign reversed if that one is a card. Clear `balance` when the account changes, as `setType` does.
- For an existing account, the balance field doesn't say that blank keeps the current one. Add a hint, ideally showing the current balance.
- `import-form.ts` `choose`: `choose(null)` (a cancelled file dialog) returns before incrementing `callCount`. An in-flight read can then still appear, and `loading` stays true until it does. Increment the count and set `loading` to false before the null return.
- "No transactions were found in that file." gives no next step. For CSV, suggest checking the columns; for PDF, suggest the CSV download. An empty CSV says "Choose the date and amount columns." with no columns to choose.
- A CSV row dated before 1990 is shown in the preview but rejected on save with "Invalid input: rows.3.date". Skip it when reading, or name the row in the message.
- The error from `saveRequest` stays visible after the user fixes the field. Clear it when the draft changes.
- After an import or a removal the focused button disappears and focus falls to the page body. Move it to the success message or the "Import" heading.
- Screen reader users tabbing the preview hear only "Import row 3". Include the date, amount and "Already imported?" in the checkbox's name or description.
- Two imports with the same account and date range give identical "Remove import into ..." labels. Add the transaction count.
