VERDICT: PASS

All three round 1 changes are fixed. Checked by reading the code; no tests or browser run by me.

- Unreadable balance on an existing account: `saveRequest` now returns the amount error and sends nothing.
- Remove: now a two-step inline confirm with the count and "labels" in the question. Focus goes to Cancel, and back to Remove on cancel.
- PDF over 10 MB: stopped before upload, with a message that gives the next step.

## Required changes

None.

## Suggestions

- `packages/web/src/ImportSection.tsx` (file input): the input now keeps its value after a read error, so choosing the same file again fires no change event in a browser. A retry after a failed PDF request (server unreachable) then seems to do nothing. Clearing the value on click (`onClick={(e) => { e.currentTarget.value = ""; }}`) would allow the retry and keep the focus.
- `packages/web/src/ImportSection.tsx` (`PastImports`): after the confirming "Remove", focus still falls to the page body. Move it to the "Past imports" or "Import" heading.
- `packages/web/src/import-form.ts` (`doCsv`): give the CSV size message a next step, as the PDF one has ("Download a shorter date range.").
- Still open from round 1, none blocking. The most visible is a CSV row dated before 1990, which appears in the preview and then fails the whole save with "Invalid input". The others are the typed balance surviving an account change, no hint that a blank balance keeps the current one, and no next step in "No transactions were found in that file."
