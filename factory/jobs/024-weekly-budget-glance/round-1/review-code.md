VERDICT: PASS

**Required changes**

None.

Checked: `npm test` exits 0 (type check; 143 files, 3639 tests). I read all five Qwen bodies
(`weekDates`, `weeklyBudget`, `weeklyBudgetReport`, `GlanceTable`, `GlanceSection`) against the
spec's steps and `spending-limit.ts`. Money stays integer cents, the floor is the intended
rounding, no -0 gets out, and the agent report carries no bank text. AC12 (320px browser check) is
taken from `build.md`; I did not repeat it.

**Suggestions** (non-blocking)

1. `packages/shared/src/weekly-budget.ts:165-178`: `noNegZero` does nothing here. `days` and
   `daysLeft` are at least 1, and none of the other values can be -0 (`Math.max(0, -0)` is +0).
   The helper and its calls could be dropped.
2. `packages/web/src/App.tsx:119`: the reworded doc comment line is much longer than the lines
   around it; re-wrap it.
