VERDICT: PASS

I ran `npm test` in the worktree: type check clean, 128 files / 3066 tests pass. (I did not run `npm ci`.) This round
I reviewed the round 2 commit (`6d96fec..3b7c228`) and the surrounding code of `planBody`, `connect` and `remove`.

Round 2 items, both fixed:

1. `planBody` now sums the attachments of every `multipart/alternative` branch and leaves `cut` as the chosen
   branch's. The new test covers both cases I reproduced, and its expected count of 1 would be 0 with the old code.
2. A sign-in that was running when its inbox was removed now saves nothing and answers 409. The count is noted before
   the sign-in, compared inside the serialized save, and raised only after the removal is written. The tests cover a
   reconnect, a second first-time sign-in, and another address being left alone.

## Required changes

None.

## Suggestions

- `packages/server/src/mail-source.ts:32`: `REMOVED_MESSAGE` is the only one of these messages without a full stop.
- `packages/web/src/email.ts` (`apply`), carried from rounds 1 and 2: a reply to a newer poll can make an action's
  reply look old, so a refused sign-in would show no message. The window is very small on localhost.
