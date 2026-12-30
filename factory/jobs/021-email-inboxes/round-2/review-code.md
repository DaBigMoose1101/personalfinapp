VERDICT: CHANGES

I ran `npm test` in the worktree: type check clean, 128 files / 3062 tests pass. (I did not run `npm ci`.)

Round 1: all three required changes are fixed. `searchCriteria` uses `setUTCDate` and has non-UTC tests;
`planBody` walks every child of non-alternative multiparts and sets `cut` only when text is dropped; the
child-process logging test covers AC5 (I did not repeat the builder's check that it fails with `logger: false`
removed). The decoder, deep-HTML `cut` and fallback-placement suggestions are also done.

## Required changes

1. `packages/server/src/mime-text.ts:149` (`planBody`, `multipart/alternative`): when a branch is chosen, the
   function returns `attachments: chosen.attachments`, so attachments in the other branches are lost. Its own
   contract (line 56 area) says "plan every child as a branch (their attachments count ...)", and only the
   no-branch-chosen path does that. Reproduced, both give `0` instead of `1`:
   `alternative[plain, html, text/calendar with name="invite.ics"]` and
   `alternative[mixed[plain, pdf attachment], html]`. The agent is then told a message has no attachment when
   it has one. Fix: in that return, use `branches.reduce((s, b) => s + b.attachments, 0)` (leave `cut` as
   `chosen.cut`), and add a `mime-text.test.ts` case for an attachment in a branch that is not chosen; no
   present test would catch this.

## Suggestions

- `packages/web/src/email.ts` (`apply`), carried from round 1: a GET still in flight when an action is sent can
  start a newer poll (during the launch check) whose reply makes the action's reply look old, so a refused
  sign-in would show no message. The window is very small on localhost. Applying action replies regardless of
  GET numbering would close it.
