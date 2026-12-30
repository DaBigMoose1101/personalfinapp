VERDICT: CHANGES

`npm test` in the worktree: type check clean, 128 files / 3048 tests pass. (I did not run `npm ci`.)

## Required changes

1. `packages/server/src/imap-source.ts:137` (`searchCriteria`): the day after `to` is computed with the
   local-time `setDate`/`getDate` on a UTC midnight. Across a DST change the result is not midnight UTC, and
   imapflow adds another 24 h to a `BEFORE` value that is not midnight. Reproduced: with
   `TZ=America/New_York`, `to: "2026-11-01"` gives `before = 2026-11-02T01:00Z`, which `searchCompiler`
   sends as `BEFORE 03-Nov-2026`, so mail from 2 November is returned. This breaks "inclusive dates" (AC6).
   Fix: `toDate.setUTCDate(toDate.getUTCDate() + 1)`. Add a test that runs `searchCriteria` with a non-UTC
   zone around a DST change (set `process.env.TZ` in the test and restore it) and expects exact UTC
   midnight; the current test cannot catch this under UTC.

2. `packages/server/src/mime-text.ts:153-156` (`planBody`): parts dropped by `res.parts.slice(0, remaining)`
   do not set `cut`. Reproduced: `mixed[ mixed[5 text], mixed[8 text] ]` gives 10 parts and `cut: false`, so
   3 parts vanish and the agent is told `truncated: false`. The spec says anything left out sets `cut`.
   The same loop also `break`s once 10 parts are collected, so later attachments are never counted
   (`mixed[ mixed[10 text], pdf attachment ]` gives `attachments: 0`) and `cut` is set although no text was
   left out. Fix: walk every child; add its attachments; set `cut` only when `res.parts.length > remaining`.
   Add tests for both shapes (the present test at `mime-text.test.ts:52` only covers a flat list).

3. AC5, "no log line" (`packages/server/src/imap-source.ts:413-414`): no test captures console or
   stdout/stderr during a sign-in, so removing `logger: false` / `emitLogs: false` (imapflow then logs by
   default) would fail nothing; the builder notes the gap in `build.md`. Add a test that captures
   `process.stdout.write`, `process.stderr.write` and `console.*` during a successful and a refused or
   echoing sign-in with a marked password, and asserts that nothing containing it (or nothing at all) is
   written. Check that it fails with `logger: false` removed.

## Suggestions

- `mime-text.ts` `htmlToPlain` / `limits.maxDepth: 200`: deeper HTML becomes "..." without setting `cut`.
  `build.md` declares this, but it is the same "anything left out sets `cut`" rule.
- `mime-text.ts:197-216` (`decodeBytes`): spaces after "=" are skipped before the hex test too, so
  `a = 41 b` decodes to `a A b`, although its brief says any other "=" is kept. Test the two hex digits at
  `i + 1`, and use the whitespace skip only for soft line breaks. Malformed input only.
- `mime-text.ts:142` (`planBody`): the fallback is attached to `chosen.parts[0]`, not the first HTML part. If
  the chosen branch is `mixed[plain, html]`, `readMessage` ignores it (`part.html` is false).
- `web/src/email.ts` `apply`: a poll GET that replies while an action is in flight can schedule a further GET
  with a higher request number; the action's reply is then discarded, including its error message. The
  window is very small on localhost. Applying action replies regardless of GET numbering would close it.
