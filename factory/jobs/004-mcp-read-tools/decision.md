ESCALATE

The code works and I found nothing that must be fixed before merging. This job adds a second access token,
stores it in a file, and lets an AI agent read the data. My rules send authentication changes and new ways of
sending data to a third party to a person. `docs/architecture.md` already plans a separate agent token, but not
that it is saved to disk.

## Question for you

**Is it OK for an AI agent to get access this way?**

- Each `npm start` makes a second random token and writes it, with the port, to
  `~/.local/share/personalfinapp/agent-session.json`. Only your user account can read the file.
- Any program running as you can use that token to read the four reports. Such programs can already read the data
  files themselves. The token can't change anything or open the dashboard's data route.
- Ctrl+C removes the file. Closing the terminal window may leave it behind. The old token no longer works, but
  until the next start the MCP server would send it to whatever program is using that port.
- Whatever the tools return goes to your AI provider: balances, merchants, amounts and dates. Today that is only
  made-up sample data. Runs of 8 or more digits in bank text are masked; shorter ones and people's names are not.

If yes, run `/factory approve 004-mcp-read-tools`. If not, run `/factory rework 004-mcp-read-tools <note>` and say
what to change (for example, "also remove the file when the terminal closes").

## Qwen

24 functions: 19 passed first try, 5 were patched, 0 fell back to Claude. Review round 1 needed four more patches,
each passing on the first try.

## Checks

1. **Reviews:** pass. All four files in `round-2/` start with `VERDICT: PASS`. The required changes from round 1
   are in the code.
2. **Tests and clean tree:** pass. `npm test` in the worktree exits 0 (34 files, 700 tests), and
   `git status --short` is empty afterwards.
3. **Acceptance criteria:** pass, from reading the code and tests. I also merged the branch in a scratch clone,
   where `npm ci && npm test` exits 0, then ran the app and the MCP server on temporary sample data:
   - All four tools are listed as read-only and answer.
   - Total in ($66,961.72) and out ($52,265.35) match my own sum of the 713 raw transactions, in all three
     reports that give them.
   - The session file has mode 0600 and is gone after SIGTERM. The tools then say the app isn't running.
   - Not tested: a real Claude Code session.
4. **Merge:** pass. `git merge-tree` exits 0.
5. **Only what the spec asks for:** pass, with one trivial extra. `packages/server/src/main.ts` also swaps
   `console.error` for `process.stderr.write` and moves one line, with no change in behaviour.

## Small things, not blocking

- `claude mcp add`, as the README gives it, makes the tools available only in the folder where you run it. Add
  `--scope user` to have them everywhere.
- If something else answers on the port with a redirect, the message is "isn't running" rather than "unexpected
  answer". The redirect is not followed. The spec can be read either way.
- `reports.ts` has two unused variables (`ZERO` in `accountsReport`, `acc` in `transactionsReport`'s row mapping).
- Before the Plaid job serves real data: restrict the format of transaction and account ids, which are returned
  uncleaned outside `untrusted`, and change the "Sample data" notice.
