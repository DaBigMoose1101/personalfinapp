VERDICT: CHANGES

`npm test` in the worktree: type check clean, 42 files and 934 tests passed; `git status` is clean afterwards.

My round 3 review had no required changes. The round 3 fixes are in place: a failed lookup writes one line with a
fixed cause (no name, address or error text) and the agent is told to say so, and the examples named in `rework.md`
(`PAYPAL *$5.99`, `Acct 123/456/789`, `123_456_789`, `Card 12 [number] 34`) are now removed. The tests would catch
a wrong answer in those paths. No money handling changed.

## Required changes

1. `packages/server/src/lookup.ts:81-82` (`isMonthGlued`): a day and month joined by punctuation is still sent.
   Running `lookupQuery(cleanBankText(x))`: `ACME 25-DEC`, `ACME DEC-25`, `ACME 25/Dec`, `ACME Dec/5`,
   `ACME 25.Dec` and `ACME 5-January` all come back unchanged, while `ACME 25DEC` and `ACME 25 December` lose the
   number. These are dates, which the user's decision says are never sent, and README.md and
   `docs/architecture.md` say the app removes dates found inside a name. Fix: in rule d, remove the separators
   (`[^\p{L}\p{Nd}]`) from the word as well as the number before testing for a month name, or treat `-`, `/` and `.`
   between a number and a month as glued. Update the contract comment, and add `25-DEC`, `DEC-25` and `25/Dec` to
   the `lookupQuery` table in `lookup.test.ts`. Keep `7-Eleven` as it is.

## Suggestions

1. `lookup.ts`: a currency code glued to a short amount is sent (`Shop USD25`, `Shop 25USD`). The README only
   promises currency signs and decimals, so this is within what is documented; it could be handled with item 1.
2. `lookup.ts` (`lookupQuery`): `let text` can be `const`.
3. `lookup.ts` (`searchService`/`failureCause`): with `redirect: "error"`, a redirecting service is reported as
   "could not connect", which may send the user looking in the wrong place.
