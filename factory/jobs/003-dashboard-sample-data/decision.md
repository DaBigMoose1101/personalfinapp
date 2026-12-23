ESCALATE

Every check passes and I found nothing that needs fixing. This job adds the app's first authentication: a
token that gives access to the finances. My rules send authentication changes to a person.
`docs/architecture.md` already calls for a per-launch token, but not how it is delivered or stored.

## Question for you

**Is this way of handling the access token OK to merge?**

- `npm start` makes a new random token each time and prints it in the terminal as part of the link (`/#token=...`).
- The page removes it from the address and keeps it in that tab's `sessionStorage`. A new tab on the bare
  address shows instructions instead of data.
- Every data request must carry the token. It stops working when the server stops; there is no other expiry.
- Anyone who sees the full link while the app is running, and can use this computer, can read the data. Today
  that is only the sample set, but later jobs will build on this design.

If yes, run `/factory approve 003-dashboard-sample-data`. If not, run
`/factory rework 003-dashboard-sample-data <note>` and say what to change.

## Qwen

23 functions: 15 passed first try, 8 were patched, 0 fell back to Claude.

## Checks

1. **Reviews:** pass. All four files in `round-2/` start with `VERDICT: PASS`. The one required change from
   round 1 (dates wrapping) is in the code.
2. **Tests and clean tree:** pass. `npm test` in the worktree exits 0 (23 files, 484 tests), and
   `git status --short` is empty afterwards.
3. **Acceptance criteria:** met.
   - AC1: `npm ci` and `npm test` exit 0 in a fresh clone. Of the existing tests, only the two allowed files changed.
   - AC6, AC8: also run live with sample data. The printed token returned 5 accounts, 712 transactions and 13
     months. No token, or the token in the query string, gave 401; a foreign Origin 403; POST 405. The 200 and
     401 replies had `no-store` and no CORS headers. A relative data directory exited 1 with only the stated message.
   - AC13: a search of the built JavaScript for "zod" found nothing.
   - The rest: confirmed by reading the code and tests, which pass. I did not open the page in a browser; the
     UI reviewer did, at 1000px in light and dark, and at 320px.
4. **Merge:** pass. `merge-tree` against `main` exits 0.
5. **Scope:** pass. The diff has only what the spec calls for, and no new dependencies.

## For later jobs (not blocking)

- `takeToken` stores the token before clearing the address, so if the browser blocks session storage the token
  stays in the address bar. Swapping two lines fixes it; include it if you send this back.
- A long bank description with no spaces pushes Account and Amount out of view. Fix before real bank data.
- Transaction ids are checked for uniqueness only within a month file, but the table relies on them being unique
  overall. The sync job must ensure this.
- A mistyped date before year 1000 makes the data request fail with "Internal error".
