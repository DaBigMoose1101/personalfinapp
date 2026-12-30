VERDICT: PASS

## Required changes

None.

## Suggestions

1. `packages/shared/src/receipt-check.ts:221` (`markerBefore` step 5, repeated from round 6): the look-back loop has no limit, though
   its comment says at most 4 letters. No slowdown was found, so this only matters for matching the comment.

## Round 6 follow-up

The one required change is fixed. `markerAfter` again skips one whitespace character of any kind before a foreign code or symbol,
while currency words, lower-case codes and `USD` stay limited to the same line.

- The four quoted cases (`$22.50\nEUR`, `$22.50\n€`, `USD 22.50\nGBP`, `Total\n22.50\nEUR\nSave $22.50`) give `not-usd` again, and
  the new tests pin them. `22.50\nUSD` is still not USD.
- 1.5 million random short texts were compared with the versions before (`a32e74e`) and after (`a385e66`) the round 5 rework. None
  is accepted now that either version refused.

## What was checked this round

- The round 6 commit (`c481d78`) line by line. It changes only `receipt-check.ts` and its tests.
- The rest of the non-test code in the diff again, with no problem found:
  - **Authorization:** the agent's only new route is `submit-receipt`. Approve, reject, attach and unmatch are dashboard routes.
  - **Injection:** email text is only shown as React text, no path is built from input, and `transactionId` must be a current candidate.
  - **Privacy:** the body is not stored, only a sha256 that includes it. Errors are fixed messages or field paths, never values.
  - **Integrity:** changes are queued, the duplicate check is repeated in the queue, and imports write bank files from
    `readBankSources`, so email expenses can't get into them.
- Fourteen repeated patterns of 512 KiB, in subject and body at once, each took under 0.15 seconds.
- No new third-party dependency and no secret.
- `npx vitest run receipt restrictions email-http`: 9 files, 537 tests passed. The full suite and type check were not run.
