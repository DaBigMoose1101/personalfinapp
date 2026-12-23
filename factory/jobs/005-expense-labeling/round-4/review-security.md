VERDICT: CHANGES

## Required changes

1. `packages/server/src/lookup.ts:63-108` (`lookupQuery`, steps 3d and 3e): common forms of dates and amounts inside a
   merchant name are still sent. The month and currency checks need the whole word to match exactly, so punctuation or
   a joined currency code defeats them. Run through `cleanMerchant` and then the real `lookupQuery`, these come out
   unchanged:
   - Dates: `ACME DEC-25`, `ACME 25-DEC`, `ACME 25/DEC`, `ACME Dec, 25`, `ACME (Dec 25)`, `ACME Dec - 25`
   - Amounts: `ACME USD25`, `ACME 25USD`, `ACME USD-25`, `ACME (USD 25)`, `ACME USD - 25`, `ACME .99`

   **Why it blocks:** the user decided "never amounts, dates or accounts". `rework.md` requires removing them from the
   name and documenting whatever still gets through. `build.md` lists `.99` and `12 CHF`, but none of the other forms
   above. `README.md:83-88` says without exception that dates and amounts with decimals are removed, and
   `docs/architecture.md` says the same of amounts and dates, so a user would turn lookup on with a wrong picture of
   what leaves the computer.

   **Fix:**
   - For the month and currency checks, ignore punctuation at the edges of words, and skip words that are only
     punctuation when looking at neighbors.
   - Drop a word made only of a month or a USD/EUR/GBP/CAD code plus digits, with any punctuation between them.
   - Drop a number that starts with a decimal point (`.99`).
   - Add the examples above to the `lookupQuery` table in `lookup.test.ts`. Keep the existing cases for `7-Eleven`,
     `Forever 21`, `Pier 1 Imports` and `Market 5` passing.
   - Make README, the architecture document and `build.md` match what remains (for example `12 CHF`).

## Suggestions

1. `packages/server/src/lookup.ts:56-60`: `!!g acme` is still sent as it is. As I understand SearXNG, words starting
   with `!` choose engines or redirect, so bank text could override the user's engine choice. Removing leading `!`
   from words would prevent that. Not tried against a live service.
2. `packages/server/src/lookup.ts:169`: the promise from `reader.cancel()` is neither awaited nor caught. Adding
   `.catch(() => {})` rules out an unhandled rejection.
3. Carried over: the dashboard doesn't show which labels the agent set (`TransactionsSection.tsx`).
4. Carried over: `approveRule` in `labeling.ts` would silently store nothing for a hand-made proposal file whose
   merchant is `"__proto__"`. The API can't create one.

## What was checked

- Round 3 had no required security changes. Its first suggestion became required through `rework.md`. The examples
  named there (`PAYPAL *$5.99`, `Acct 123/456/789`, `123_456_789`, `Card 12 [number] 34`) are fixed and tested. The
  forms in required change 1 are what that fix misses.
- `failureCause` and the new terminal line use only fixed text and an HTTP status. They contain no merchant, address,
  reply or error text, and the tests check the exact line.
- The agent still can't send its own text: the merchant must match a stored transaction before anything is sent.
  Redirects, the timeout, the size limit and the address rules are unchanged.
- The other server, MCP, shared and web function bodies in the diff were read again: token separation, check order,
  proposal ids, input errors, the agent's limits and React text rendering. No new problem was found.
- No dependencies were added, and no secrets or real financial data were found in the diff.
- `npm test`: 42 files and 934 tests passed; the worktree was clean afterwards. The tests miss required change 1
  because they have no month or currency code next to punctuation, and no currency code joined to a number.

Not tested: a real search service or a real agent.
