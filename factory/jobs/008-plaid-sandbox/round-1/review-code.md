VERDICT: CHANGES

`npm test` exits 0 in the worktree (64 files, 1560 tests) and `git status` is clean afterwards. I read every function body. The server-side code (mapping, Plaid client, key reading, sync and write order, link watching, routes) matches the spec, and I found no blocking problem in it.

## Required changes

1. `packages/web/src/banks.ts:157-167` (`applyError`), with `applyOk` at 147-149: a GET failure replaces a failed action's message and then never clears.
   - Sequence: connect, cancel or sync fails (`actionProblemRef` holds its message), then the follow-up GET fails too. `applyError` calls `setProblem` with the GET text without checking the action message. Later successful GETs skip `setProblem(null)` because `actionProblemRef` is not null, so the GET error stays on screen until the next action.
   - Reproduced in a scratch copy: POST 502 `Plaid down`, GET 500 `Internal error`, then GET 200. `problem` is still `Internal error` after the successful GET and 60 s more.
   - This breaks the function's own contract ("problem is the action's message if there is one, else the GET's ... Keep the two apart").
   - Fix: keep the GET message in its own state or ref and derive `problem = action ?? get`. A successful GET clears only the GET message. Add a test in `banks.test.tsx` for failed POST, failed GET, successful GET: the action's message is shown throughout. No current test covers this.

2. `packages/web/src/banks.ts:104-140` (`useBanks`): dead code and leftover model reasoning.
   - `applyResult` is never called, and it is a second, different version of the apply logic.
   - The comments inside and after it are thinking aloud ("Let me re-read the requirements", "Actually, let me use a ref", "Redefine applyResult with proper problem handling").
   - Fix: delete `applyResult` and those comments, and declare `actionProblemRef` with the other refs.

## Suggestions

- `packages/web/src/banks.ts:215-345`: `connect`, `cancel` and `sync` repeat the same 40 lines, and the follow-up GET repeats `loadBanks()`. One `send(path)` helper, with the in-flight guard in `connect` and `sync`, and `loadBanks()` for the follow-up, would remove most of it and fits naturally with required change 1.
- `packages/mcp/src/server.ts:18`: the comment still says `Says "Sample data" because only that set is served`. Both halves are now false.
- `packages/server/src/banks.ts` (`watchLink`): `result as LinkDone` is not needed, since the two early returns already narrow `result` to the done case.
- `packages/shared/src/plaid-map.ts` (`mapLiabilities`): a `purchase_apr` entry with a null percentage is passed over for a later one, while the doc says to use the first. The effect is negligible.
