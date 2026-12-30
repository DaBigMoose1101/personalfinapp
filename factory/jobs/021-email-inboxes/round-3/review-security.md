VERDICT: PASS

## Required changes

None.

## Suggestions

None new. Still open from earlier rounds, and `rework.md` says to leave them: in `packages/shared/src/email-text.ts`, links
without a scheme on an IP address, an `xn--` domain or a domain with a trailing dot keep their query, and card numbers
split by dots are not masked. Both follow the spec's wording.

## Earlier points

| Point | Result |
|---|---|
| `planBody` drops attachments of branches not chosen (round 2, suggestion 1) | Fixed: all branches are summed. The test covers an attachment in an unused branch and a named calendar part |
| A reconnect saves an inbox removed while it was signing in (rounds 1 and 2) | Fixed, see below |

**The removal fix** (`packages/server/src/email.ts`): `connect` notes how often the address has been removed before it signs
in, and compares again inside the file queue, before writing. `remove` counts only after its write succeeds, in the same
queue, so no removal can fall between the comparison and the write. Both sides build the key from provider and lowercase
address. The error is a fixed message, and the count is kept in memory only, never in a reply. The tests check that the
file has neither the inbox nor the new password, that a second first-time sign-in is also stopped, that another address
isn't affected, and that connecting again later works.

One harmless case: a reconnect started while the removal is still being written is also refused, and trying again works.

## What was checked

- The whole round 2 fix diff (five files in `packages/server/src`). It adds no dependency, route, log line or stored data.
- Read again: `email.ts`, `email-files.ts`, `imap-source.ts`, `mime-text.ts`, `email-api.ts`, `app-email.ts`,
  `email-text.ts`, and the diffs of `server.ts`, `main.ts`, the MCP server and the inputs. Fixed hosts, TLS checks,
  read-only access, token separation, the password's handling and the cleaning are as in round 2. The web code has not
  changed since round 2 and was not read again.
- Ran the 10 email test files: 249 tests pass. Did not run the full suite, the agent restriction tests or the build.
- `npm audit --omit=dev`: the same 3 high findings from `domutils`, the accepted risk in `docs/security-check.md`. No package
  changed, so the round 1 finding that the conversion doesn't reach the affected functions still applies.
