# 022: Expenses from email - build

## Summary
The agent submits receipts with the new `submit_receipt` tool (25 tools). The app checks them, then attaches, asks or suggests.
- `shared`: `receipt-check.ts` and `receipts.ts` (new), `receiptsSchema`, four input schemas, overview types.
- `server`: `receipts.ts` (new), `readBankSources` / `readLabelSources` split, five routes, `submitted` in email search, settling after syncs and imports, `withinBankDates` in forecast, spending limit, cost cuts and debt payoff, sample data.
- `mcp`: `submit_receipt`. `web`: `ReceiptsSection.tsx`, the receipt line in the transaction list, the chat phrase.
- Docs: README, `docs/architecture.md`, `docs/security-check.md`, `agent/AGENTS.md`.

Lines outside FACTORY markers that I wrote myself (wiring in existing functions, not Qwen's): `readOverview`, `readDebtPayoff`, `applyChange`, `readAgentEmail`, `imports.ts`, `applyBankUpdate`, `agent-api.ts`, `app-email.ts`, `server.ts`, `sample.ts`, `App.tsx`, the transaction table, plus schemas and constants.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| find-numbers | packages/shared/src/receipt-check.ts | qwen | yes |
| marker-before | packages/shared/src/receipt-check.ts | qwen | yes |
| marker-after | packages/shared/src/receipt-check.ts | qwen | yes |
| text-currencies | packages/shared/src/receipt-check.ts | qwen | yes |
| find-occurrences | packages/shared/src/receipt-check.ts | qwen | yes |
| mentions-refund | packages/shared/src/receipt-check.ts | qwen | yes |
| refund-mask | packages/shared/src/receipt-check.ts | qwen | yes |
| check-receipt-amount | packages/shared/src/receipt-check.ts | qwen | yes |
| candidates-for | packages/shared/src/receipts.ts | qwen | no |
| settle-receipts | packages/shared/src/receipts.ts | qwen | no |
| settle-labels | packages/shared/src/receipts.ts | qwen | no |
| receipt-transactions | packages/shared/src/receipts.ts | qwen | no |
| possible-duplicate | packages/shared/src/receipts.ts | qwen | no |
| within-bank-dates | packages/shared/src/receipts.ts | qwen | no |
| read-label-sources | packages/server/src/overview.ts | qwen | no |
| receipt-lists | packages/server/src/overview.ts | qwen | no |
| receipt-refs | packages/server/src/overview.ts | qwen | no |
| fingerprint-of | packages/server/src/receipts.ts | qwen | yes |
| check-receipt-date | packages/server/src/receipts.ts | qwen | yes |
| read-receipt-state | packages/server/src/receipts.ts | qwen | yes |
| commit-receipts | packages/server/src/receipts.ts | qwen | yes |
| settle | packages/server/src/receipts.ts | qwen | yes |
| submit-receipt | packages/server/src/receipts.ts | qwen | yes |
| approve-receipt | packages/server/src/receipts.ts | qwen | yes |
| reject-receipt | packages/server/src/receipts.ts | qwen | yes |
| attach-receipt | packages/server/src/receipts.ts | qwen | yes |
| unmatch-receipt | packages/server/src/receipts.ts | qwen | yes |
| apply-receipt-change | packages/server/src/change-api.ts | qwen | yes |
| mark-submitted | packages/server/src/email-api.ts | qwen | yes |
| register-receipt-tools | packages/mcp/src/server.ts | qwen | yes |
| receipt-note | packages/web/src/TransactionsSection.tsx | qwen | yes |
| receipt-details | packages/web/src/ReceiptsSection.tsx | qwen | yes |
| receipt-suggestion | packages/web/src/ReceiptsSection.tsx | qwen | yes |
| receipt-choice | packages/web/src/ReceiptsSection.tsx | qwen | yes |
| receipts-section | packages/web/src/ReceiptsSection.tsx | qwen | yes |

## Acceptance criteria
| AC | Met | Shown by |
|---|---|---|
| 1 | yes | `npm test`; no new dependency; `web/src/bundle.test.ts` (no zod) |
| 2 | yes | `shared/src/receipt-check.test.ts` |
| 3 | yes | `server/src/receipts.test.ts` "refuses ... (AC3)"; sample refund and EUR in `receipt-check.test.ts` |
| 4 | yes | `server/src/receipts.test.ts` "(AC4)" |
| 5 | yes | `shared/src/receipts.test.ts` (candidatesFor, settleReceipts), `server/src/receipts.test.ts` "(AC5, AC6)" |
| 6 | yes | `server/src/receipts.test.ts` "the user's choices" |
| 7 | yes | `server/src/receipts.test.ts` "(AC7)". Export is checked for the transactions data set only; budgets through the overview |
| 8 | yes | `server/src/receipts.test.ts` "(AC8)" and the concurrent submission test |
| 9 | yes | `server/src/receipts.test.ts` "settling after syncs and imports" |
| 10 | yes | same |
| 11 | yes | same (`everyStored`) |
| 12 | yes | `server/src/receipts.test.ts` "(AC12)" |
| 13 | yes | `server/src/receipts-http.test.ts` |
| 14 | yes | `mcp/src/receipt-tools.test.ts`, `server/src/agent-restrictions.test.ts` (harness gained `approve_receipt`, `reject_receipt`), `receipts-http.test.ts` (`submitted`) |
| 15 | yes | `web/src/receipts.test.tsx` |
| 16 | yes | `server/src/receipts.test.ts` "(AC16)"; docs by reading, no test |

## Tests
`npm test` (type check and vitest): 135 files, 3506 tests passed, type check clean. The project has no linter.

Changes to existing tests: tool count 24 to 25, `receipt` and the two receipt lists in expected overviews and web fixtures, `submitted` in search results, `email-receipts.json` in the sample file list, `readAgentEmail`'s new `dir` argument, `submit_receipt` arguments where every tool is called.

Every new test failed against the stubs except "stops a sync and an import before any write when the receipts are damaged", which tests wiring I wrote.

Errors in my own tests, fixed during the build: the `refused` helper started the promise before attaching a handler (unhandled rejections); one HTTP fixture wrote a January transaction into the March file. Tests added after the skeleton: a picked choice moves the label; an orphan label is kept; receipt error ids are unique.

## Choices the spec left open (for reviewers)
- An open receipt with exactly one candidate (not possible after settling) is listed as a choice.
- A trailing currency marker includes forms like `5.00 C$` (foreign). A minus only counts before the number or symbol.
- `attachReceipt` and `unmatchReceipt` read the bank sources a second time inside the queued task (same data as `state.bank`, no behaviour difference).

## Review responses

### Round 1
Required changes (all done):

| Review | Change | What I did |
|---|---|---|
| code 1 (also security suggestion 1) | ignored refund phrases blanked only once | Tests for repeated phrases failed first. Qwen added the `g` flag and replaces with a space |
| ui 1, ux 2 | candidate list sat beside the whole-receipt buttons | `.rules li > ul` takes its own full-width row, no indent (`styles.css`) |
| ui 2 | long subject widens the table | `.receipt-note { overflow-wrap: anywhere; min-width: 10rem }`, button stays `normal` |
| ux 1 | one click removed an expense for good | Inline confirmation as in `PastImports`: "Remove this expense? That email can't be submitted again.", focus on Cancel and back. Tests failed first; Qwen patched `receipt-note` |

The two CSS changes have no test and I did not check them visually.

Qwen's first confirmation patch called `useState` after the early `return null`, against the rules of hooks. A second patch moved the calls up. The test I added for it ("gains or loses its receipt") also passes against the bad code, because React does not report a change between no hooks and some, so it does not guard this. The `Output` line in `tasks/TransactionsSection.tsx.round-1b.md` wrongly says it failed.

Suggestions taken: muted colour and smaller button for the receipt line; README says "Reject" and "Remove" are permanent.

Suggestions not taken:
- `($5.00)` and `$5.00-`: outside the spec's rules. (The newline marker, `.45` and `$1 234.56` gaps were closed in the rework below.)
- Confirmation or note for "Reject" and "Not this receipt": not in the spec; README covers "Reject".
- "Submit it once it has been paid." shown to dashboard users: the spec fixes the wording.
- Bold first line of a receipt item; `markerAfter`, `settle`, `attachReceipt` and `unmatchReceipt` tidying: no behaviour change.

### Rework after round 2 (`rework.md`)
All three rules are done in `receipt-check.ts`, with doc comments updated and tests that failed first.

| Rule | What changed |
|---|---|
| 1. Marker stays across a line break | `markerAfter`: a following digit takes the marker only on the same line |
| 2. Bare `.` or `,` before a number | `findNumbers` skips the run |
| 3. Space-grouped thousands | `findNumbers` skips every part when the first 1 to 3 digits have a currency marker before them |

Qwen's first patch looped forever in `findNumbers` (I stopped the test run); the second patch passed.

These rules refuse more than before, on purpose:
- Any number directly after `.` or `,` is skipped, so `USD.45` or `No.45` with no space no longer counts.
- A marked 1 to 3 digit number followed by one space and three digits is skipped with it, so `$5 100 points` does not count as $5.00.

### Rework after round 3 (`rework.md`)
| Rule | What changed |
|---|---|
| 1. Unmarked amounts are never USD | `findOccurrences` takes USD only from the amount's own marker. All five quoted emails give `not-usd` (tests failed first) |
| 2. Remove what served the old rule | `unmarkedIsUsd` and the checks behind it are gone from `textCurrencies`; tests, doc comments and `tasks/receipt-check-2.md` updated. One Qwen patch, passed first try |
| 3. README | Two limits added. Nothing in `docs/`, the tool description or the error messages stated the old rule |

One point differs from `rework.md`: it says `$1'234.56` is read as 234.56. That was true before rule 1. Now 234.56 there has no marker, so it is refused (`not-usd`), and only `$1.00` passes. `1 234.56 USD` and `1'234.56 USD` are still read as 234.56. The README says what the code does, and tests pin all of these.

Also refused now, because the amount has no marker of its own: `Total (USD): 45.00`, `USD: 45.00`, `45.00 $`, two spaces after `$`, and `45.00 USD 2 items` on one line (the `USD` goes to the following digit).

### Round 4
| Review | Required change | What I did |
|---|---|---|
| code 1 | an unmarked amount took the trailing `USD` or `$` of the number on the line above | Done. Tests for the three quoted emails and `1.00 $` failed first; one Qwen patch to `marker-before`, passed first try. `Total USD` or `Total $` on its own line above the amount still counts |

Suggestion taken: the README now says the `$` or `USD` must be written directly with the amount (ux).

Not taken:
- A marker on a line with no number still counts for the line below, so `USD\n22.50 kr` and `$\n22.50 kr` are `ok` (security 1). The code review asks for that layout to keep working.
- `$45.00 pesos` and `$45.00 cad` are `ok`, and U+2028 is not treated as a line break (security 2 and 3).
- `submit_receipt` telling the agent to report refusals (ux), the CSS and label polish (ui, ux) and code tidying: optional, not in the spec.

### Rework after round 5 (`rework.md`, with the corrected point 1)
| Rule | What changed |
|---|---|
| 1. Spaced dollar prefix | `markerBefore`: `AU $5`, `C $5` and the other prefixes except `A`, `S`, `R` are foreign, for that amount only. `US $5` stays USD |
| 2. More `$` currencies | The 21 codes are in `FOREIGN_CODES` and `DOLLAR_CODES`; `CUP` and `TOP` are not |
| 3. Currency words | `markerAfter`: a listed word (any case) or lower-case code right after the number is foreign. `pound` and `real` are left out (`$5.00 pound cake`, `$5.00 real value`); `pounds` and `reais` count |
| 4. USD marker on another line | Neither `markerBefore` nor `markerAfter` takes it, so `Total USD\n45.00`, `Total $\n45.00` and `45.00\nUSD` are refused. The round 4 line-break test is replaced by the plain rule |
| 5. README | Limits updated |

Tests failed first. One Qwen patch for `marker-before` and `marker-after`. Outdated expectations changed: `Total USD\n45.00` and `Total $\n45.00` are now `not-usd`, and `22.50 EUROS` is now foreign.

Seen while checking, not changed: `$22.50 Mexican pesos` is `ok`, because only the listed words directly after the number count (the README says unlisted wording can be missed).

### Round 6
| Review | Required change | What I did |
|---|---|---|
| code 1, security 1 | a foreign code or symbol on the line below the amount was no longer seen (a regression from my round 5 rework) | Fixed. Tests failed first; one Qwen patch to `marker-after`, passed first try. The same-line limit now applies only to currency words and lower-case codes; `22.50\nUSD` is still not USD |

My round 5 tests did not cover a foreign marker on the next line. As a check, 1,000,000 random short texts were run through this version and the one before the round 5 rework (`a32e74e`): none is accepted now that was refused then.

Not taken: the unbounded look-back loop in `markerBefore` (still linear), the `[A-Za-z]` word boundary (only refuses more), the `$` branch tidying, and the UI and UX suggestions.

## Qwen
35 functions: 19 never patched, 16 patched (counting review fixes and rework), 0 fell back to Claude. Most patches on one function: `marker-after` (5: 1 in the build, 4 in reworks and reviews) and `marker-before` and `receipt-note` (3 each). Some first-run calls failed without writing (llama server JSON parse errors, a 32k context overflow, a length cut-off); those briefs were split or made self-contained and rerun.
