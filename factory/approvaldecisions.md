# Approval decisions

On 2026-12-23 the user asked the orchestrator (Claude) to handle factory approvals
from then on and record each decision here. Newest last.

How the orchestrator decides when a job reaches `needs-human`:
- **Rework** if the recommendation is reasonable and makes a real difference.
- **Approve** if what's left has a negligible effect, or if the approver only needs a
  go-ahead and the risk fits what the user has already accepted.
- Approving means merging into local `main`. It never includes pushing, and it doesn't
  cover things only the user can do, such as creating accounts or entering keys.

Each entry says who decided, what was decided, why, and which risks were accepted.

## 007-dashboard-chat

- **Rework after round 2 (2026-12-23), decided by the user.** The UI review wanted space
  above the chat error message. Security, UX and code passed.
- **Approved after round 3 (2026-12-23), decided by the user.** All reviews passed. The
  approver escalated because the chat sends financial data to Anthropic.
  - Accepted: chat messages and the data Claude looks up go to Anthropic; use of the
    user's Claude account with no spending limit; Claude can label transactions and
    change charts without asking; no OS sandbox.
  - Untested at merge: a real Claude account, the chat in a browser, and Remote Control
    being off.
  - Revisit before production Plaid: the spending limit and the sandbox.

## 008-plaid-sandbox

- **Approved after round 2 (2026-12-23), decided by the orchestrator under the user's
  delegation.** All reviews and the approver's checks passed, and no rework was
  recommended. The approver escalated only because the job contacts a new outside service
  (Plaid) and stores credentials.
  - Why: it's what the backlog item asked for, it's off by default, the Plaid address is
    fixed to the sandbox, and only made-up bank data is involved.
  - Accepted: sandbox access tokens stored in plain text in a user-only file, as the
    architecture says; banks can't be disconnected (the user chose to leave this out).
  - Untested at merge: the real Plaid sandbox, which needs the user's keys. Tests used a
    fake Plaid server.
  - Revisit before production Plaid: remove the connection at Plaid when its token can't
    be saved, revoke access when starting over, check the token file's permissions when
    reading it, and change the MCP notice that says the data is made up.
  - Minor: one test in `banks.test.tsx` fails in time zones with a half-hour offset.

## 017-statement-import

- **Rework after round 2 (2026-12-24), decided by the orchestrator under the user's
  delegation.** Security and UX passed. UI wants space between "Show more" and the Import
  button; code wants two React hooks moved above an early return in `PastImports`.
  - Why: both are small, clear fixes to problems the round 1 fixes introduced.
- **Merged after round 3 (2026-12-24).** All reviews passed and the approver approved, so
  no delegated approval was needed.
  - Untested at merge: real bank statements, and the Import section in a browser.
  - Known minor issues: a CSV row dated before 1990 fails the whole save with "Invalid
    input" unless unticked; choosing the same file again after a failed PDF read may do
    nothing; a typed balance stays when the account is changed.

## 019-production-plaid

- **Approved after round 2 (2026-12-29), decided by the orchestrator under the user's
  delegation.** All reviews and the approver's checks passed, and no rework was
  recommended. The approver escalated because the job makes real bank data possible.
  - Why: merging connects nothing. The default stays `sample`, and production needs the
    setting, a production secret and the user's click.
  - Covers the merge only. **Left for the user to accept before connecting a real bank:**
    the chat sends what Claude looks up to Anthropic, with no OS sandbox or spending limit
    (job 007 said to revisit both before production, and this job only documents them);
    tokens and financial data in plain text in user-only files; and a duplicate bank may
    use up a permanent connection slot.
  - User requirement added during the job: the AI has no access to the bank account, only
    to data the server has pulled from Plaid. Job 018's sign-in link tool was removed.
  - Untested at merge: real Plaid, sandbox or production, including a sign-in renewal; and
    the dashboard in a browser. Try the sandbox first.
  - Known minor issues: a connection that fails at the token exchange doesn't say a slot
    may be used or to check `my.plaid.com`; a damaged items or slots file gives no next
    step (don't delete either).

## 020-more-chat-agents

- **Approved after round 2 (2026-12-29), decided by the orchestrator under the user's
  delegation.** All reviews and the approver's checks passed, and no rework was
  recommended. The approver escalated because Google becomes a possible recipient of
  financial data, and because only Gemini was added.
  - Why: the user asked for these agents, and merging sends nothing. Claude stays the
    default; Gemini needs the user's own key and their choice in the picker.
  - Codex and Grok were left out because they couldn't be limited to the app's tools. The
    spec says to leave out such an agent rather than weaken a test.
  - Covers the merge only. **Left for the user before using Gemini:** Google's terms say
    content sent on unpaid use may improve its products and be read by human reviewers,
    and advise against sending sensitive information. Paid use isn't used that way. The
    README doesn't say this.
  - Untested at merge: a real Gemini key, the picker in a browser, and network traffic
    with the shipped Gemini settings.
  - Known minor issues: closing the app just after Gemini crashes may leave its saved chat
    in the temp folder (from reading the code); the "Not sent" alert clears after about
    2 s; a Gemini key without permission is reported as a missing key.

## 021-email-inboxes

- **Rework after round 2 (2026-12-30), decided by the orchestrator under the user's
  delegation.** Security, UX and UI passed. Code wants attachments counted in every version of
  an email, not only the one that is read.
  - Why: it is a small, clear fix. Added to it: an inbox removed while it is being reconnected
    must not be saved again with its password, which security had raised as a suggestion.
- **Approved after round 3 (2026-12-30), decided by the orchestrator under the user's
  delegation.** All reviews and the approver's checks passed, and no rework was recommended.
  The approver escalated because someone must accept the risks below.
  - Why: merging connects nothing. The default stays `sample` with made-up mail, and a real inbox
    needs another data set and the user's own app password.
  - Covers the merge only. **Left for the user to accept before connecting an inbox:** the app
    password is stored in plain text in a user-only file and allows more than reading; email text
    goes to Anthropic or Google, and hidden instructions in it could mislead the agent; and
    `npm audit` reports 3 high findings in `domutils`, in functions the app doesn't call.
  - Untested at merge: a real email provider, and the Email section in a browser.
  - Known minor issues: some links without a scheme keep their query text, and card numbers split
    by dots aren't masked.

## 022-expenses-from-email

- **Rework after round 2 (2026-12-30), decided by the orchestrator under the user's
  delegation.** All four reviews passed, but the amount check still had known gaps: a EUR total
  followed by a line starting with a digit could pass as USD, `.45 USD` was read as $45.00, and
  `$1 234.56` as $234.56.
  - Why: the user asked that non-USD amounts are never recorded as USD, and a wrong amount can
    attach to a bank transaction without review. The fixes are small.
- **Rework after round 3 (2026-12-30), decided by the orchestrator under the user's
  delegation.** All reviews passed, but the approver escalated: an amount without its own currency
  marker counted as USD when a `$` appeared anywhere, so `Total 22.50 euros` with "Save $1" passed.
  - Why: it breaks the user's rule that non-USD amounts are never recorded as USD, and the approver
    recommended the fix. Accepted cost: a real USD receipt that shows only `Total 45.00` is refused.
- **Rework after round 5 (2026-12-30), decided by the orchestrator under the user's
  delegation.** All reviews passed, but the approver escalated: `AU $22.50` (with a space),
  `COP $45,000.00`, `$500.00 pesos` and `USD` alone on the line above `22.50 kr` still passed as USD.
  - Why: it is the same user rule, and the approver recommended the fix. Accepted cost: receipts
    that put `$` or `USD` on a separate line from the amount are refused.
  - Accepted as limits, to be listed in the README: a bare `$` in an email that names no other
    currency, unlisted currency words, rare line separators, and the odd formats in `rework.md`.
- **Merged after round 7 (2026-12-30).** All reviews passed and the approver approved, so no
  delegated approval was needed.
  - Untested at merge: a real inbox, and the new section in the running dashboard.
  - Known minor issues: `$22.50 Mexican pesos` still passes as USD; "Reject" is permanent and has no
    confirmation; a refused amount is reported as "isn't in the email" even when the agent sees it.

## 024-weekly-budget-glance

- **Merged after round 2 (2026-12-31), decided by the orchestrator under the user's
  delegation.** All reviews passed and the approver approved, but the first test run after removing
  the markers failed 1 of 3640 tests: `packages/web/src/main-pages.test.tsx:25`, the page title.
  - Why: it is a timing flake in job 023's test, not this change. The test reads the title as soon as
    the nav link appears, but the title is set slightly later. Only marker comments had been removed.
    The same code then passed 3 of 3 full runs, and that test passed 6 of 6 runs alone.
  - Accepted risk: the test isn't fixed and can fail again. Waiting for the title would fix it.
  - Known minor issue: Home shows two different weekly amounts and doesn't say why they differ.
