# 005: Expense labeling, build

## Summary
- shared: `categories.ts`, `labels.ts` (which category wins, and the user's past choices), rule proposal and input schemas, `spendingByMonth`, `categoriesReport`.
- server: proposal and category files, effective labels, `labeling.ts`, `change-api.ts` (POST routes), `GET /api/agent/categories`.
- mcp: `get_categories`, `label_transactions`, `propose_merchant_rule`, and instructions on how to categorize.
- web: category selects, `SpendingSection`, `RulesSection`, `CategoriesSection`, the save line.
- README.md and docs/architecture.md updated.

## Rework after round 4: your categories, then ask
- **Merchant lookup removed completely:** tool, route, setting, code, tests and docs. Nothing goes to a search service. This also settles the round 4 lookup findings and the service choice listed in earlier versions of this file.
- **Your own categories:** created in the dashboard under "Your categories"; stored in `categories.json`; offered on every transaction.
- **Earlier choices:** the new `get_categories` tool gives the category names and, per merchant, the category to use. Code decides it: an approved rule, else the only category you have set for that merchant, else none (a conflict).
- **Asking:** the agent is told to follow `use`, to label others only when sure, and otherwise to ask you in the chat, grouped by merchant.

Defaults where you gave no answer (change any of them):
- Only you create categories, in the dashboard. The agent's token is refused.
- The built-in categories stay. Every category of yours counts as spending.

Choices `rework.md` did not fix:
- Names are 1 to 40 characters, at most 50 of them, and can't reuse a built-in name, ignoring case.
- "Your choice" means a category you set in the dashboard or a rule you approved. Agent labels never count.
- `get_categories` lists at most 200 merchants; it can be asked about one.
- `npm run sample-data` also empties your categories.

Limits to know:
- **An answer you give in chat is saved as the agent's label**, so it doesn't count as your choice unless you approve the rule the agent offers. Making it count directly would let the agent's token set your labels, which was not decided.
- Categories can't be renamed or removed, so a typo stays. Worth a follow-up.
- Following earlier choices and asking are instructions to the model; no code forces them. A terminal agent may have its own web tools.
- A refused category name shows as "Couldn't save: <why> Reload the page to see the latest.", though reloading isn't needed.
- Not tried with a real agent. The new section was checked only as static markup at 360px in headless Firefox.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| read-session | packages/mcp/src/app-client.ts | qwen (1 patch) | yes |
| request-app | packages/mcp/src/app-client.ts | qwen | yes |
| fetch-report | packages/mcp/src/app-client.ts | qwen | yes |
| send-change | packages/mcp/src/app-client.ts | qwen | yes |
| dashboard | packages/web/src/App.tsx | qwen | no |
| app | packages/web/src/App.tsx | qwen (1 patch) | no |
| apply-change | packages/server/src/change-api.ts | qwen (1 patch) | yes |
| use-changes | packages/web/src/changes.ts | qwen (1 patch) | no |
| change-error | packages/server/src/labeling.ts | qwen | no |
| enqueue | packages/server/src/labeling.ts | qwen | yes |
| label-transactions | packages/server/src/labeling.ts | qwen (2 patches) | yes |
| propose-rule | packages/server/src/labeling.ts | qwen (1 patch) | yes |
| set-user-label | packages/server/src/labeling.ts | qwen (1 patch) | yes |
| approve-rule | packages/server/src/labeling.ts | qwen | yes |
| reject-rule | packages/server/src/labeling.ts | qwen | yes |
| remove-rule | packages/server/src/labeling.ts | qwen | yes |
| clean-merchant | packages/shared/src/labels.ts | qwen | no |
| effective-labels | packages/shared/src/labels.ts | qwen (1 patch) | yes |
| rule-effect | packages/shared/src/labels.ts | qwen | yes |
| post-change | packages/web/src/load.ts | qwen | yes |
| run-tool | packages/mcp/src/server.ts | qwen | no |
| create-mcp-server | packages/mcp/src/server.ts | qwen | yes |
| read-label-sources | packages/server/src/overview.ts | qwen | no |
| read-data-set | packages/server/src/overview.ts | qwen | no |
| read-overview | packages/server/src/overview.ts | qwen (1 patch) | no |
| spending-by-month | packages/shared/src/reports.ts | qwen | no |
| rules-section | packages/web/src/RulesSection.tsx | qwen (1 patch) | yes |
| write-sample-data | packages/server/src/sample.ts | qwen | yes |
| save-status | packages/web/src/SaveStatus.tsx | qwen (1 patch) | no |
| read-body | packages/server/src/server.ts | qwen (1 patch) | yes |
| respond-to-change | packages/server/src/server.ts | qwen | yes |
| handle-request | packages/server/src/server.ts | qwen | yes |
| spending-section | packages/web/src/SpendingSection.tsx | qwen (2 patches) | no |
| list-proposal-ids | packages/server/src/storage.ts | qwen | yes |
| list-rule-proposals | packages/server/src/storage.ts | qwen | yes |
| write-rule-proposal | packages/server/src/storage.ts | qwen | yes |
| delete-rule-proposal | packages/server/src/storage.ts | qwen | yes |
| category-select | packages/web/src/TransactionsSection.tsx | qwen | yes |
| transaction-table | packages/web/src/TransactionsSection.tsx | qwen | no |
| transactions-section | packages/web/src/TransactionsSection.tsx | qwen | no |
| normalize-category-name | packages/shared/src/categories.ts | qwen | yes |
| merchant-choices | packages/shared/src/labels.ts | qwen | yes |
| categories-report | packages/shared/src/reports.ts | qwen | yes |
| add-category | packages/server/src/labeling.ts | qwen (1 patch) | yes |
| read-agent-report | packages/server/src/agent-api.ts | qwen (1 patch) | yes |
| category-label | packages/web/src/format.ts | qwen | no |
| categories-section | packages/web/src/CategoriesSection.tsx | qwen | no |

## Acceptance criteria
| AC | Met | Shown by |
|---|---|---|
| AC1 | yes | `npm test` exits 0; `npm ci` succeeded at the start. Existing tests changed only for the tool count, new overview fields, the category cell and section headings |
| AC2 | yes | `shared/src/labels.test.ts` |
| AC3 | yes | `server/src/spending-sample.test.ts` |
| AC4 | yes | `labelTransactions` in `server/src/labeling.test.ts`; 0, 101 and repeated ids in `changes-http.test.ts` |
| AC5 | yes | "applies an approved rule everywhere..." in `labeling.test.ts` (overview, and the reports on `readDataSet`, which the agent routes use) |
| AC6 | yes | `proposeRule` in `labeling.test.ts` |
| AC7 | yes | "keeps all of twenty parallel changes" |
| AC8 | yes | `server/src/changes-http.test.ts` |
| AC9 | yes | path ids in `labeling.test.ts` and `proposals.test.ts` |
| AC10 | yes, changed by the rework: seven tools, `readOnlyHint` on the five read tools | `mcp/src/server.test.ts` |
| AC11 | yes | `web/src/changes.test.tsx` |
| AC12 | yes | `server/src/sample.test.ts`, `web/src/bundle.test.ts`; `git status` clean after `npm test` |
| AC13 | yes | README.md, docs/architecture.md |

Added by the rework: custom categories in `shared/src/categories.test.ts`, `labeling.test.ts` and `web/src/changes.test.tsx`; earlier choices in `labels.test.ts`, `reports.test.ts` and `changes-http.test.ts`.

## Tests
`npm test` (type check, then vitest): 42 files passed, 889 tests passed. The repo has no linter.

Existing tests changed because behaviour changed: values such as `pets` are now valid category names, so tests that used them as invalid now use an unusable name; the tool list; the new overview field, data file and section heading.

## Review responses
### Round 1
| Required change | What was done |
|---|---|
| Code 1: crash when the chosen month leaves the list | The shown month is derived while rendering, no state is set during render, and the hook comes before the early return. Test added |
| Code 2: missing keys and remounted "Your rules" | Fragment with two conditional sections instead of an array. Test checks the same DOM node stays and nothing is logged |
| UI 1: long merchant names overflow | `.rules li > *` may shrink and wrap anywhere; buttons stay whole. Screenshot at 360px |
| UI 2: count sits high; merchant and category run together | No bottom margin on the count; the merchant is bold (class `merchant`) |
| UI 3: spending total too plain | Class `total` on the total and on "No spending this month." |
| UX 1: failed save gives no next step | The save line shows "Couldn't save: <message> Reload the page to see the latest." The "app isn't running" message is unchanged. One existing assertion updated to match |

The CSS itself has no automated test; tests check the class names it uses.

Suggestions from all four reviews were not taken, except those the required rewrites covered (the missing keys, hooks order). Worth a follow-up: marking agent labels in the dashboard (security), arrow keys saving each category on a closed select (UX), and focus after Approve, Reject or Remove (UX).

### Round 2
All four reviews passed with no required changes. A lookup rework followed.

### Round 3
Both required changes concerned the merchant lookup and were made; the lookup has since been removed.

### Round 4
| Required change | What was done |
|---|---|
| Code 1 and security 1: some dates and amounts in a merchant name were still sent | Settled by removing the lookup, as `rework.md` directs. Nothing is sent |

### Round 5
| Required change | What was done |
|---|---|
| Code 1, security 1, UX 1: a damaged `categories.json` was overwritten and your categories lost | The four `.catch` calls are removed, so damage gives "categories.json is damaged" (500) and nothing is written. Tests cover all four functions and their routes |
| UI 1: one long category name widened the whole Category column | `select.category` is capped at 12rem. Checked at 1000px with a 40-character name and a seven-figure amount: no sideways scroll. A very long name is cut off in the closed menu and shown in full when open |

Suggestions from round 5 were not taken. Worth a follow-up: an error from `list_transactions` for a category that doesn't exist (a misspelling now returns no transactions), dropping "Reload the page" from a refused category name, telling the agent to ask by merchant when `totalMerchants` exceeds the list, and renaming or removing categories.

## Qwen
First build: 40 functions, 32 passed first try, 8 patched once. Later rounds are recorded in `functions.json`.
Rework after round 4: 18 functions written or rewritten; 17 passed first try, `read-agent-report` was patched once (type errors). 0 fell back to Claude in any round.
Round 5: 4 functions patched once together (the `.catch` removal); all passed.
