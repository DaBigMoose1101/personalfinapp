VERDICT: CHANGES

`npm test` in the worktree: type check clean, 42 files and 880 tests passed; `git status` is clean afterwards.

The round 4 required change is settled: the merchant lookup is gone (no code, setting, route or docs left).
Money handling is unchanged and stays in integer cents. One problem in the new category code.

## Required changes

1. `packages/server/src/labeling.ts:317` (`addCategory`): `.catch(() => [] as string[])` swallows every read
   error, not only a missing file (`readDataFile` already returns `[]` for that). If `categories.json` is damaged,
   fails the schema (for example a hand edit) or can't be read, the next "Add category" writes a list holding only
   the new name, and all the user's other categories are permanently lost. Reproduced: file
   `["Kids","Hobbies","Pets",]`, then `addCategory(dir, "Gifts")` succeeds and the file becomes `["Gifts"]`.
   Labels and rules that use the lost names stay behind, and their selects have no matching option.
   The same `.catch` at lines 78, 150 and 217 turns a damaged file into "No category has that name" instead of the
   500 "categories.json is damaged" that AC8 and the storage rules require for damaged files.
   Fix: remove all four `.catch(...)` calls, so `DataFileError` and file system errors pass through. Add tests that
   with a damaged `categories.json`, `addCategory`, `setUserLabel`, `labelTransactions` and `proposeRule` reject
   with `DataFileError` and the file's bytes are unchanged.

## Suggestions

1. `packages/server/src/agent-api.ts:99-151`: the new `try`/`catch ReportInputError` around `categoriesReport`,
   `cashFlowReport` and `moneyFlowReport` is dead code, since none of them throws it. Remove it.
2. `list_transactions` with a category that doesn't exist (a typo, or `kids` for `Kids`) now returns zero
   transactions, where the old enum refused it. An error that points to `get_categories`, as the changing tools
   give, would stop the agent reporting "no spending" for a misspelled name.
