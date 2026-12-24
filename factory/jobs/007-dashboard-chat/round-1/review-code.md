VERDICT: CHANGES

`npm test` in the worktree: type check clean, 57 files and 1256 tests passed, `git status` clean afterwards.
Items 1 to 4 were each reproduced with a temporary vitest file in a scratch copy of the worktree.

## Required changes

1. `packages/web/src/chat.ts:96-151` (`applyResult`, `loadChat`): **endless retry loop after unmount.** Cleanup aborts
   the requests, but an aborted request resolves as `{status: "error", message: NOT_RUNNING}`. `applyResult` applies it
   and sets a 2 s retry timer. That timer calls `loadChat` with the same aborted signal, which fails again, and so on
   forever. Reproduced: unmount with the first GET in flight gives 11 fetch calls in 20 s, with a timer still pending.
   This happens whenever a request is in flight as the page locks (401) or the section unmounts, and breaks
   "Unmounting stops timers and requests". `stop` and `reset` go through the same path.
   Fix: after every await, do nothing if that request's `signal.aborted` (in `loadChat`, `send`, `stop`, `reset`).
   Test: the "stops its timers and requests on unmount" test only unmounts with nothing in flight. Add one with a
   pending fetch that rejects on abort, then assert no further calls and `vi.getTimerCount() === 0`.

2. `packages/web/src/chat.ts:172, 202, 212`: **an older reply can replace a newer one.** `send`, `stop` and `reset` take
   their request number after the reply arrives, so a POST reply always counts as newer than a GET that started after it
   and has already been applied. Reproduced: Stop sent, a later poll returns `idle`, then the Stop reply returns `working`
   and the shown state goes back to `working`. A slow New chat (it can wait 30 s) is the realistic case. This contradicts
   the spec and the hook's own docstring ("Every request gets a number that grows").
   Fix: `const requestNumber = ++requestNumberRef.current` before the `await` in all three, and have `send` use
   `applyResult` for its "ok" case. Add a test with a late POST reply (the existing one only covers a late GET).

3. `packages/web/src/chat.ts:183-185` (`send`): **no retry after a failed send.** It sets `problem` and schedules nothing,
   so when idle the message stays until the user acts, and a 409 (another tab is working) never brings in that state.
   Reproduced: after a 409, no further request in 20 s. The spec says "A failed request sets `problem` ..., and polling
   retries every 2 seconds".
   Fix: handle the failed send through `applyResult` (with item 2), so `send` returns false and the retry is scheduled.
   Note that the retry's successful GET clears `problem`, so the "keeps the text ... shows the reason" test still passes
   only for the first 2 s, which is what the spec describes.

4. `packages/web/src/ChatSection.tsx:103` (`handleSubmit`): **text typed while a send is in flight is erased.**
   `text` and `sentText` are the same value from the same render's closure, so `text === sentText` is always true.
   Reproduced: send "first", type more before the reply, and the box is emptied.
   Fix: `setText((current) => (current === sentText ? "" : current))`. Add a test that types before the send resolves.

## Suggestions

- `packages/server/src/agent-process.ts:257` (`killGroup`): when the group is already gone, the 2 s SIGKILL timer is not
  cleared. It still signals `-pid` later (a reused id could be hit, though that is very unlikely) and keeps the event loop
  alive. `clearTimeout` it in the `resolve` path of the interval.
- `packages/server/src/main.ts:110-111`: with `process.once`, a second Ctrl-C while `chat.close()` is waiting (up to 30 s
  during a slow startup) kills the app by default action. The adapter is detached, so it does not get that signal.
  Consider keeping a handler installed that ignores repeats.
- `packages/web/src/chat.ts`: an applied `idle` reply leaves an already scheduled retry timer running, giving one extra
  GET. Clearing the timer whenever an "ok" reply is applied would fix it.
- No test covers `startClaude`'s 30 s startup timeout, which the spec calls out. A test with fake timers or an injectable
  timeout would protect it.
