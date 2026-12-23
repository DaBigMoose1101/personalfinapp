ESCALATE

The code works, all five checks pass, and I found nothing that must be fixed before merging. It needs you because
the AI agent's token, read-only until now, can now change your data. The spec says this may need your approval at
merge. There is also one behavior that may not be what you meant.

## Questions for you

**1. Is it OK for the agent to change data this way?**

- It can set labels at once, without asking you. It can also suggest merchant rules, which do nothing until you
  approve them.
- It can't replace a category you set or a rule you approved, approve its own rules, or create categories.
- The dashboard doesn't show which labels the agent set. If it wrongly labels spending as `transfer`,
  `card_payment` or `loan_payment`, that spending leaves your totals and nothing points to it.
- As before, any program running as you can use this token. Only made-up sample data is served today.

**2. Should an answer you give in the chat count as your own choice?**

- You asked the agent to reuse how you categorized a merchant before. Today that covers only categories you set in the
  dashboard and rules you approved.
- A chat answer is saved as the agent's label. When I tried it, the merchant had no earlier choice on record
  afterwards. So the agent may ask again, and it can later change that label.
- The agent is told to offer a rule after you answer. Approving it in the dashboard makes the answer stick.
- Making chat answers count directly would mean trusting the agent to report what you said.

If both are fine as they are, run `/factory approve 005-expense-labeling`. If not, run
`/factory rework 005-expense-labeling <note>` and say what to change (for example, "mark the agent's labels in the
dashboard").

## Qwen

From `build.md`:
- First build: 40 functions, 32 passed first try, 8 patched once.
- Rework after round 4: 18 functions, 17 passed first try, 1 patched once.
- Round 5: 4 functions patched once together, all passed.
- 0 fell back to Claude in any round.

## Checks

1. **Reviews:** pass. All four files in `round-6/` start with `VERDICT: PASS`. The round 5 required changes are in
   the code.
2. **Tests and clean tree:** pass. `npm test` in the worktree exits 0 (42 files, 889 tests), and
   `git status --short` is empty.
3. **Acceptance criteria:** pass, from reading the code and the list of tests. `rework.md` changes AC10 from six tools
   to seven. I also merged the branch in a scratch clone, where `npm ci && npm test` exits 0, then ran the app and the
   MCP server on temporary sample data:
   - Seven tools are listed, and only the two that change things are not marked read-only.
   - The agent's token got 401 on the three dashboard routes I tried: add category, set label and approve rule.
   - A category that doesn't exist was refused, and worked once added from the dashboard's side.
   - An approved rule changed all 39 matching transactions. The agent couldn't override it. Removing it restored the
     earlier categories.
   - Each month's spending total equaled that month's money out.
   - Not tested: a real agent. Following your earlier choices and asking when unsure are instructions to the model;
     no code forces them. I didn't look at the dashboard in a browser.
4. **Merge:** pass. `git merge-tree` exits 0.
5. **Only what was asked for:** pass, counting `rework.md` as part of the spec. The merchant lookup is gone. Trivial
   extras: some reformatting in `App.tsx`, and error handling in `agent-api.ts` that can never run.

## Small things, not blocking

- Categories can't be renamed or removed, so a typo stays.
- `npm run sample-data` also deletes your own categories, rules and waiting suggestions in the sample set.
- If the agent asks for transactions in a misspelled category, it gets none instead of an error.
- A refused category name says to reload the page, which doesn't help.
