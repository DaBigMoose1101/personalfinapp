APPROVE

The code matches the spec, every check passed, and nothing here needs a person: the feature is read-only and computed on
each read, with no stored data, migration, authentication change, new dependency or new third party. It is easy to undo.

## Qwen

24 functions: 13 passed first try, 10 passed after patches, 1 fell back to Claude (`scheduled-dates`).
Round 1: four functions patched once each, all passed.

## Checks

1. **Reviews:** all four files in `round-2/` start with `VERDICT: PASS`.
2. **Tests:** I ran `npm test` in the worktree: exit 0, type check clean, 75 files and 1812 tests passed.
   `git status --short` was empty afterwards.
3. **Acceptance criteria:** AC1 to AC12 are met. I read `forecast.ts`, the report, route, tool, web section, docs and the
   new and changed tests against the spec. I also ran the forecast on the sample data (the AC5 bills, income and dates and the
   AC7 points came out as specified) and on 3,000 random data sets, including transactions on unknown accounts: every point
   added up, `lowest` was never above a point, `nextDate` was always after `asOf`, and there was no `-0`.
4. **Merge:** `git merge-tree --write-tree main` exits 0. `main` has no commits the branch lacks.
5. **Scope:** nothing beyond the spec that matters. Small extras: the `h3` and `name-cell` CSS rules and class names came
   from the round 1 UI review. The heading lists in `App.test.tsx` and `changes.test.tsx` also changed, which AC1 doesn't
   name but the new section requires.

## Known and accepted

- Optional review suggestions left open: no test pins the rounding of a fractional daily average or the half-month mean-gap
  limits, `nameOf` can return `""` instead of null (its caller treats both the same), and detection runs twice per forecast.
- The running page was not viewed in a browser. The UI reviewer checked a static mock with the branch's CSS.
