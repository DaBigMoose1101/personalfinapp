VERDICT: PASS

`npm test` in the worktree: type check clean, 81 files and 1864 tests passed.

Round 1 passed with no required changes. Since then:

- Suggestion 1 (recurring savings interest) is done. The new test would fail if `savingsData` lost
  its label filter, since the interest would then count as savings too.
- Suggestion 2 (`item.ids.includes` in `limitItems`) was not done. It was optional and `build.md`
  says so.
- The only other change is the `.table-scroll + p` margin rule in `packages/web/src/styles.css` and
  its test. I found no problem with it.

I read the function bodies again and found no new correctness problem.

**Required changes**

None.

**Suggestions**

None new.
