ESCALATE

The code works, all five checks pass, and I found nothing that must be fixed before merging. It needs you because
this job lets the AI agent's token change more of your data. The spec says that may need your approval at merge, as in
jobs 004 and 005.

## Question for you

**Is it OK for the agent to create, replace and remove charts without asking you first?**

- Changes apply at once. An open, visible dashboard shows them within a few seconds.
- The agent can replace or remove any saved chart, and there is no undo. It is told to remove one only when you ask,
  but no code enforces that. What is lost is only the chart's settings: the agent can make it again, and no
  transactions, labels or rules are touched.
- There can be at most 20 charts, and you can remove any of them in the dashboard.
- The token's other limits stay. It was refused on the three dashboard routes I tried. As before, any program running
  as you can use it. Only made-up sample data is served today.

If yes, run `/factory approve 006-chart-specs`. If not, run `/factory rework 006-chart-specs <note>` and say what to
change (for example, "only I can remove or replace charts").

## Qwen

From `build.md`:
- First build: 37 functions, 29 passed first try, 8 were patched (7 once, `remove-chart` twice), 0 fell back to Claude.
- Round 1: three more patch calls, all passed first time. Over both, 28 functions were never patched and 9 were.
- Round 2: one patch call (`chart`), passed first time.
- One other call was cut off and wrote nothing. It worked after its brief was split in two.

## Checks

1. **Reviews:** pass. All four files in `round-3/` start with `VERDICT: PASS`. The label fix from `rework.md` is in the
   code, with three new test cases.
2. **Tests and clean tree:** pass. `npm test` in the worktree exits 0 (50 files, 1097 tests), and `git status --short`
   is empty afterwards.
3. **Acceptance criteria:** pass, from reading the code and tests. `npm ci && npm test` also exits 0 in a scratch
   clone. There I ran the app and the MCP server on temporary sample data:
   - Ten tools are listed, with the hints the spec gives.
   - Three charts saved through the MCP server appeared in the dashboard's data, and the revision went from 1 to 4.
   - Dining by month matched my own sum of the raw transactions for all 12 months. The in, out and net chart matched
     the app's cash flow, and the category chart added up to the same months' money out.
   - A line chart by category was refused, with the rule in the message.
   - `npm run sample-data` removed the charts.
   - Not tested: a real agent, or the page in a browser (my screenshot attempt failed). The UI reviewer looked at the
     Charts section alone in rounds 1 and 2, in light mode. Nobody has looked at dark mode, the full page, or the final
     label fix in a browser; tests check that fix by position only.
4. **Merge:** pass. `git merge-tree` exits 0.
5. **Only what the spec asks for:** pass.

## Small things, not blocking

- The spec's rule that `category` needs money out only can be read two ways. The builder applied it to grouping by
  category, not to filtering by one, so a chart of money in for one category is allowed. That looks right to me.
- A damaged chart file stops the whole dashboard from loading, as other damaged files do. The error names the file.
- On a narrow screen, a monthly chart opens scrolled to the oldest months.
- After Remove, keyboard focus is lost. Two charts with the same title have identical Remove button names.
