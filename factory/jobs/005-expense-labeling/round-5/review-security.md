VERDICT: CHANGES

## Required changes

1. `packages/server/src/labeling.ts:317` (`addCategory`): a damaged or unreadable `categories.json` is silently
   replaced, and the user's categories are lost. `readDataFile(dir, CATEGORIES_FILE).catch(() => [])` turns every
   failure into an empty list, and the function then writes that list plus the new name.

   **Reproduced** with the real function in a temporary directory. With `["Kids","Hobbies","Pets",]` (a stray comma),
   adding `Garden` succeeded and left only `["Garden"]`. A valid file with no read permission gave the same result.

   **Why it blocks:** this destroys user data and reports success. The other data files reject with `DataFileError`
   and stay untouched. A missing file already gives `[]` through `empty()`, so the catch only hides real errors.

   The same catch is at lines 78, 150 and 217 (`labelTransactions`, `proposeRule`, `setUserLabel`). Nothing is lost
   there, but damage is hidden: built-in categories still save, and the user's own are refused with "No category has
   that name" instead of a 500.

   **Fix:** remove all four `.catch(() => [] as string[])`, so that storage errors pass through and give a 500.
   Add tests, because none covers a damaged `categories.json`:
   - `addCategory` rejects and leaves the file's bytes unchanged.
   - Each of the three other functions rejects and writes nothing.
   - `POST /api/categories/add` answers 500 without the file's contents. The existing damaged-data test in
     `changes-http.test.ts` damages other files, so for this route its 500 comes from `readOverview`, after the
     category was already written.

## Suggestions

1. Carried over: the dashboard doesn't show which labels the agent set (`TransactionsSection.tsx`), so spending hidden
   by a wrong `transfer` label is hard to notice.
2. Carried over: `approveRule` in `labeling.ts` would silently store nothing for a hand-made proposal file whose
   merchant is `"__proto__"`. The API can't create one.

## What was checked

- **Round 4:** its required change is settled. The merchant lookup is gone: no tool, route, setting, code or docs
  remain, and nothing in the diff contacts an outside service. The MCP client only calls 127.0.0.1.
- **Access:** `/api/categories/add` needs the dashboard token and refuses the agent's; `GET /api/agent/categories` is
  the reverse. HTTP tests cover both. Host, Origin, method and token are checked before the body is read.
- **Agent limits:** the agent can't create categories, use one that doesn't exist, set a user label, or approve a
  rule. Its own labels never count as the user's earlier choices.
- **Category names:** control, format and bidirectional characters, `__proto__` and built-in names are refused, and
  length and number are limited. Names and merchants are rendered only as React text.
- **`get_categories`:** merchants are cleaned and appear only inside `untrusted`. Input errors echo no values.
- **Other function bodies in the diff** were read again: proposal ids and paths, the body limit, the queue, the MCP
  client and the web code. No other problem was found.
- No dependencies were added, and no secrets or real financial data were found in the diff.
- `npm test`: 42 files and 880 tests passed; the worktree was clean afterwards.

Not tested: a real agent. Following earlier choices and asking when unsure rest on its instructions, not on code.
