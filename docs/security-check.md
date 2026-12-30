# Security check

A one-time check for job 019, before the first real bank is connected. It covers the eight rules of
the Security section of [architecture.md](architecture.md) and the rule that the agent has no access
to the bank account. All tests named here are in `npm test`, which passed (2660 tests) with the type
check. They use temporary directories and a fake Plaid: **nothing was run against real Plaid**,
production or sandbox, and no real bank was connected.

| Rule | Evidence | Result |
|---|---|---|
| 1. Keys and tokens: read only by the server, private files, nothing secret in output | `packages/server/src/plaid-files.test.ts` (`.env` and file modes), `banks.test.ts` ("unusable secret files"), `app-banks.test.ts` ("puts no key or token in a reply, output or data file"), `plaid-client.test.ts` (errors carry no secret), `main.test.ts` (production start shows no key) | Pass |
| 2. Masking: no account numbers, tokens or holder identity in tool results | `packages/shared/src/bank-text.test.ts`, `packages/mcp/src/server.test.ts` (digits masked), `packages/mcp/src/bank-tools.test.ts` ("no tool reaches the bank"). The app requests no identity product (row 3) | Pass |
| 3. No money movement: no Transfer or Auth products | `packages/server/src/plaid-client.test.ts` (exact `/link/token/create` bodies), `app-banks.test.ts` (products are only `transactions` and `liabilities`) | Pass |
| 4. Agent process: minimal environment, no shell, file or web tools, only our tools allowed | `packages/server/src/agent-restrictions.test.ts` (each agent's real program against a fake of its provider's API, including the production items, slots and data files), `agent-process.test.ts`, `agent-profiles.test.ts` | Pass, for Claude and Gemini (job 020). Codex and Grok did not meet it and are not offered. There is no OS sandbox (below) |
| 5. Terminal use: the docs say an agent the user starts has the user's access, and recommend `agent/` | `README.md` ("Ask an agent about your finances", "What the AI can see"), `packages/server/src/agent-process.test.ts` (settings in `agent/`) | Pass. A statement, not a protection |
| 6. Separate rights: 127.0.0.1 only, Host and Origin checks, per-launch tokens, a limited agent token | `packages/server/src/guard.test.ts`, `guard-token.test.ts`, `server.test.ts`, `agent-http.test.ts`, `changes-http.test.ts`, `banks-agent-http.test.ts` ("the removed sign-in route") | Pass |
| 7. Untrusted text: marked, escaped, neutralized in exports, PDFs parsed in a limited worker | `packages/mcp/src/server.test.ts` (hostile text only inside `untrusted`), `packages/shared/src/export.test.ts`, `packages/server/src/exports-http.test.ts`, `xlsx.test.ts`, `pdf-text.test.ts`, `packages/web/src/chat.test.tsx` (no HTML from text) | Pass |
| 8. Development uses only sample or sandbox data | By process, not enforced by a test. For job 019 the tests stub `fetch` or use a fake client (`app-banks.test.ts`, `main.test.ts`), with temporary `HOME` directories; production mode was never started with the real `HOME` | Pass for this job |
| Agent: no access to the bank account | `packages/mcp/src/bank-tools.test.ts` (the tools, no sign-in tool, calling every tool makes no Plaid call and changes no connection), `packages/server/src/banks-agent-http.test.ts` (no id, link or slots in replies; 401 on `/api/banks`), `agent-process.test.ts` (permission refused for the removed tool) | Pass, for the app's tools, server and chat |

## Read-only email (job 021)

All tests named here use a fake IMAP server on 127.0.0.1. **No real email provider was contacted.**

| Rule | Evidence | Result |
|---|---|---|
| 1. App passwords: private file, never in replies, results, errors or logs | `packages/server/src/email-files.test.ts`, `email.test.ts`, `imap-source.test.ts` (a server that echoes the password), `email-http.test.ts` | Pass |
| 2. Masking, with email text as the exception | `packages/shared/src/email-text.test.ts`, `packages/server/src/email-http.test.ts` (no address in the inbox list) | Pass. Email text can contain the user's name and addresses |
| 4. The agent can't read the inbox file | `packages/server/src/agent-restrictions.test.ts` (each agent, a marked production inbox file) | Pass |
| 6. The agent can't connect, check or remove an inbox | `packages/mcp/src/email-tools.test.ts`, `email-http.test.ts` (401 for the agent's token), `agent-restrictions.test.ts` (scripted calls fail) | Pass |
| 7. Email is untrusted: marked, shown as text, parsed within limits | `packages/mcp/src/email-tools.test.ts`, `agent-restrictions.test.ts` (instructions in a message arrive as marked data), `mime-text.test.ts`, `packages/web/src/email.test.tsx` | Pass. Marking is not a guarantee (below) |
| 8. Never a real inbox in development | By process; the hosts are fixed, and tests pass their own server to `createImapSource` | Pass for this job |
| Read-only mail: `EXAMINE` and `BODY.PEEK` only, nothing sent or changed, TLS before anything | `packages/server/src/imap-source.test.ts` | Pass, for the app's code. The password itself is not read-only |
| Receipts (job 022): a hostile email can at most get a receipt attached to a transaction of that exact amount and nearby date, or suggested for approval; it stores merchant, amount, date, subject and arrival time, not the body | `packages/shared/src/receipt-check.test.ts`, `receipts.test.ts`, `packages/server/src/receipts.test.ts`, `receipts-http.test.ts` (401 for the agent's token), `agent-restrictions.test.ts` (scripted approve and reject fail), `packages/web/src/receipts.test.tsx` | Pass. A wrong attachment is possible and is undone with "Not this receipt" |

Accepted risks:

- **An app password gives full mail access** to anyone who gets it, and it is stored in plain text,
  protected only by file permissions and the computer's disk encryption. Use a receipt-only address.
- **Email text goes to the AI provider**, with whatever it says about you.
- **Instructions hidden in mail** could still mislead the agent into wrong labels, charts or
  suggestions. It has no tool that sends mail, moves money or reaches the web.
- **`npm audit --omit=dev`** reports `domutils` advisories, reached through `html-to-text`: slow or
  stack-exhausting handling of very large or deeply nested documents in functions the app's
  conversion doesn't call. Input is limited to 512 KiB and 20,000 tags, and hostile cases are
  timed in `mime-text.test.ts`. There is no fixed version that `html-to-text` accepts yet.

## Dependencies

`npm audit --omit=dev`, run during this job: `found 0 vulnerabilities`. Development dependencies
were not part of that command.

## Accepted risks

- **No OS sandbox and no spending limit for the chat.** The chat runs as your user; a flaw in
  Claude Code or Gemini CLI itself isn't covered. It uses your Claude account or API key, or your Gemini API
  key, without a cap.
- **Tokens and data are in plain text.** Access tokens, transactions and balances are protected only
  by file permissions and the computer's disk encryption.
- **What the agent reads goes to the AI provider**, and in production that is real financial data.
- **An agent you start in a terminal outside `agent/`** can read the token file with its own shell
  or file tools.

## Not checked

- Real Plaid: Hosted Link in production, `/item/remove`, revoking at `my.plaid.com`, and when Plaid
  counts a slot. These rest on Plaid's public documentation.
- The dashboard in a real browser.

## Blocking items

None found.
