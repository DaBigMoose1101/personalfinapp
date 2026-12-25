APPROVE

The code does what the spec asks, every check passed, and I found no blocking defect. Nothing here needs a person's
decision: no stored data is migrated, how the app checks its tokens is unchanged (the new routes use the existing checks), no
money moves, and Plaid and the AI provider are already in use.

I considered escalating because the agent can hand over a Plaid sign-in link, which the AI provider then sees. I didn't,
because the backlog item asks for exactly that tool, the link is limited to a bank already marked as needing a sign-in, the
user can cancel it, the README says where it goes, and the app only reaches Plaid's sandbox.

**Untested at merge:** a renewal against the real Plaid sandbox (it needs the user's keys; `build.md` says how to try it), and
the Banks section in a real browser. Try the first one before production Plaid.

## Qwen counts (from build.md)
21 functions: 21 passed first try, 0 patched, 0 fell back to Claude.

## Checks
1. **Reviews:** pass. All four files in `round-2/` start with `VERDICT: PASS`, with no required changes.
2. **Tests:** pass. I ran `npm test`: exit 0, 115 files, 2587 tests. `git status --short` is clean before and after.
3. **Acceptance criteria:** met. I read the changed code, tests and docs rather than relying on `build.md`.
   - AC1: tests pass and no package file changed. A few existing tests changed beyond AC1's list (a fake `/item/get` reply,
     the hand-made `Banks`, tool arguments); each follows directly from the new features.
   - AC2 to AC5: request bodies, detection, renewal and every refusal match the spec. A renewal never exchanges a token or
     writes the items file.
   - AC6, AC7, AC10: the routes check Host, Origin, method and token before reading a body. An end-to-end test finds no key or
     token in the replies or data files, and the link only where allowed. Only a successful agent request raises the revision.
   - AC8, AC9: twenty-two tools with the right hints; the dashboard behaviour is implemented and tested.
   - AC11, AC12: the Content-Security-Policy is unchanged; README, architecture and AGENTS.md are updated.
4. **Merge:** clean. `git merge-tree --write-tree main factory/018-bank-sign-in-renewal` exits 0.
5. **Scope:** nothing the spec doesn't call for. The small CSS wrap rule came from the round 1 UI review.

## Known minor issues, not blocking
- If the sync after Plaid's page fails for another reason, the message still says the sign-in wasn't finished. The spec asks
  for this.
- The new link isn't announced or focused for keyboard and screen reader users, and after Cancel focus goes to "Connect a bank".
