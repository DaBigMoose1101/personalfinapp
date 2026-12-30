VERDICT: PASS

## Required changes

None.

## Suggestions

All in `packages/shared/src/receipt-check.ts` and not blocking: the user's approval, or a bank transaction of that exact
amount, is still needed. Each was confirmed by running it.

1. `markerBefore` step 5: a marker in its own table cell is not seen as trailing the number on its line.
   `1.00 | USD\n45.00 kr` gives `ok` for 4500. It needs the amount to be the first thing on the next line, so it is rare.
   Treating a digit followed by ` | ` as "trails a number" would close it.
2. Still open and declined in build.md, which I accept: `USD\n22.50 kr` and `$\n22.50 kr` are `ok` (the layout with the
   marker on its own line is wanted), `$45.00 pesos` and `$45.00 cad` are `ok`, and U+2028 does not end a line.

## Round 4 follow-up

- **The code review's required change (a marker trailing the number on the line above): done.** Step 5 only turns a USD or `$`
  marker into none, so it can't make a new amount pass by its own marker. Foreign markers and the credit flag are kept.
- `1.00 USD\n45.00`, `1.00 $\n45.00`, `1.00US$\n45.00 kr` and `USD 1.00 USD\n45.00` give `not-usd`, also with a tab, a no-break
  space or `\r\n`. A double space or a zero-width space is normalized by the email cleaner first, and is then refused too.
- `findNumbers` also uses `markerBefore`. `5.00 USD\n1 234.56` now gives 234.56 as an unmarked number, so it is `not-usd`.
- The ten new test rows assert exact results in both directions, so they would catch the old behaviour and over-refusal.
- My round 4 suggestions were optional; the answers in build.md are convincing.

## What was checked this round

- The round 4 fix commit (`a32e74e`), line by line. It changes only `receipt-check.ts`, its tests and one README limit.
- The non-test code of the whole diff again, every Qwen-written body included. These conclusions still hold:
  - **Authorization:** the four `/api/receipts/*` routes need the dashboard token, the submit route the agent's. Tests send no
    token and the wrong one (401). No agent tool approves, rejects, attaches or unmatches.
  - **Injection:** email text is only React text; no path is built from input; ids are UUIDs or compared with candidates.
  - **Privacy:** the body is not stored, only a sha256 that includes it. Errors are fixed messages or field paths; the new
    code logs nothing.
  - **Integrity:** changes are queued, the duplicate check is repeated in the queue, and bank files are written only from
    `readBankSources`.
- Seven repeated hostile inputs of 512 KiB, in subject and body at once, each took about 0.1 seconds or less.
- No new third-party dependency and no secret.
- Ran `npx vitest run receipt restrictions email-http`: 9 files, 427 tests passed. The full suite was not rerun.
