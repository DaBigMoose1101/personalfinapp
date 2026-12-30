VERDICT: CHANGES

## Required changes

1. **`packages/shared/src/receipt-check.ts:267` (`markerAfter`): a foreign code or symbol on the line below the amount is no
   longer seen, so amounts refused in round 5 are now accepted.** The rewrite skips one whitespace character only if it is not a
   line break. With `"22.50\nEUR"` the code then looks at the `\n` itself and returns null. The function's own comment
   (lines 257-258) says `"22.50\nEUR" stays "foreign"`, and the spec allows a marker one whitespace away. `rework.md` point 4
   takes only USD markers away from other lines. Confirmed by running both versions, for 2250:

   | Body | Round 5 | Now |
   |---|---|---|
   | `$22.50\nEUR` | `not-usd` | `ok` |
   | `$22.50\n€` | `not-usd` | `ok` |
   | `USD 22.50\nGBP` | `not-usd` | `ok` |
   | `Total\n22.50\nEUR\nSave $22.50` | `not-usd` | `ok` |

   No test covers this, so all tests pass. In 1.5 million random short texts compared between the two versions, every newly
   accepted one had this cause. This is not one of the limits `rework.md` accepts.

   **Fix:** keep the same-line rule for `FOREIGN_WORD` and `FOREIGN_LOWER_CODE`, but for codes and symbols skip one whitespace
   character of any kind (`/\s/`), as before. The existing line-break check at line 324 then does its job for `USD`; today it can
   never be reached with a line break. Add tests that fail first: `markerAfter` on `22.50\nEUR` and `22.50\n€` is `"foreign"` and
   on `22.50\nUSD` is null, plus the four rows above as `not-usd`. `$22.50 \npesos` can stay `ok`.

## Suggestions

1. `receipt-check.ts:221` (`markerBefore` step 5): the look-back loop has no limit, though the comment says at most 4 letters.
   It is still linear in practice (a 512 KiB word before ` $1` took 0.08 seconds), but `k >= i - 7` would match the comment.

## Round 5 follow-up

- My round 5 suggestions are done through `rework.md`: `1.00 | USD\n45.00 kr`, `USD\n22.50 kr`, `$\n22.50 kr`, `$45.00 pesos` and
  `$45.00 cad` are now refused. U+2028 is an accepted limit.
- `rework.md` points 1, 2, 3 and 5 are done as written. Point 4 is done for USD markers, but caused the required change above.

## What was checked this round

- The rework commit (`a385e66`) line by line. It changes only `receipt-check.ts`, its tests and the README limits.
- The non-test code of `receipts.ts` (server and shared), the routes, schemas, overview, sync and import wiring, the MCP tool and
  the web components again. No other problem found:
  - **Authorization:** no agent tool approves, rejects, attaches or unmatches; those are separate dashboard routes.
  - **Injection:** email text is only React text; no path is built from input; ids are UUIDs or compared with candidates.
  - **Privacy:** the body is not stored, only a sha256 that includes it. Errors are fixed messages or field paths.
  - **Integrity:** changes are queued, the duplicate check is repeated in the queue, and bank files are written only from
    `readBankSources`.
- Fourteen hostile inputs of 512 KiB, in subject and body at once, each took about 0.1 seconds or less.
- No new third-party dependency and no secret.
- Ran `npx vitest run receipt restrictions email-http`: 9 files, 527 tests passed. The full suite was not rerun.
