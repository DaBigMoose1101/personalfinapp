VERDICT: CHANGES

## Required changes

1. **`packages/server/src/pdf-text.ts:51` (and `docs/architecture.md`, "Import"): the PDF memory limit doesn't cover the memory a PDF actually uses.**
   `resourceLimits.maxOldGenerationSizeMb` limits only the V8 heap. PDF.js inflates streams into `Uint8Array`s, which live outside it.
   Measured with the real `readPdfLines` and default limits: a 1.5 MB PDF whose one page stream inflates to 1.5 GB took the process to
   3.2 GB RSS in 4.4 s, and the reply was "no text", not `TOO_SLOW`. Files up to 10 MiB are accepted and 20 s are allowed, so a larger
   one could use far more and get the whole app killed (not tested, to spare this machine).
   The docs say the limits "stop a bad file from hanging or exhausting the app", which is untrue for memory. The existing test
   (`heapMb: 4`) only shows that the heap limit works.
   Severity is modest: the user has to choose the hostile file, and data file writes are atomic.
   Fix, either:
   - while the worker runs, poll memory from the main thread (for example growth in `process.memoryUsage().rss` every 100 ms), terminate
     the worker with `TOO_SLOW` above a limit, and test it with a small PDF holding a highly compressed stream; or
   - if that is judged not worth it, correct the docs and the comment at the top of `pdf-text.ts` to say that only the JavaScript heap is
     limited, and that a hostile compressed PDF can still exhaust memory.

## Suggestions

1. **`packages/server/src/imports.ts`, `removeImport`:** the account filter drops every imported account with no transactions, not only
   the accounts of the import being removed, as its comment and AC9 say. Confirmed: save import A to a new account, save A again into
   account B (account A is now empty), then remove an unrelated import C. Account A and its typed balance go too. Filter on the
   `accountId`s of `importTransactions`, and add that test. `remainingTxIds` there is unused.
2. **`packages/shared/src/agent-inputs.ts`, `importId`:** `z.uuid()` accepts uppercase, but `listImports` matches lowercase only.
   Confirmed: an uppercase id saves, then never appears under "Past imports", so it can't be removed from the dashboard. The dashboard
   itself always sends lowercase. Accept lowercase only in both schemas.
3. **`packages/web/src/import-form.ts`, `saveRequest`:** for an existing account, a balance that isn't an amount (`12x`) becomes `null`, so
   the old balance is silently kept instead of showing the error in step 5 of its comment. This is correctness, not security.
4. **`packages/server/src/server.ts`, `respondToPdf`:** nothing limits simultaneous PDF reads, and each has its own worker and limits. It
   needs the dashboard's token, so the risk is low, but one at a time would make any memory limit hold for the whole app.

## Checked, no problem found

- **Access:** all three routes check Host and Origin, then POST, then the dashboard's token, before reading the body. The agent's token gets
  401, and no import tool exists. HTTP tests cover each.
- **Limits:** 2 MiB applies to save only, 10 MiB to PDF only, 256 KiB elsewhere. All tested.
- **Injection and paths:** ids are UUIDs and months come from validated dates, so no request text reaches a path. Schemas are strict. Only
  accounts with the import prefix can be written to; Plaid and sample accounts are refused.
- **Leaks:** errors are fixed messages or a schema path, never file text or values. Worker output is discarded and nothing is logged. No
  statement data goes in URLs, and the file isn't stored.
- **XSS:** bank text is rendered only as React text. No `dangerouslySetInnerHTML`.
- **Agent and export:** descriptions are stored as read, but the report and export code masks long numbers with `cleanBankText`, as for Plaid data.
- **Regular expressions:** no catastrophic backtracking seen in `statement.ts` or `pdf-worker.ts` by reading.
- **Dependency:** `unpdf` 3.1.0 is pinned, with an integrity hash, no install script and no optional peers installed. `npm audit --omit=dev`
  reports 0 vulnerabilities. No CDN addresses were found in its bundle.
- **Fixtures:** made-up data only.
