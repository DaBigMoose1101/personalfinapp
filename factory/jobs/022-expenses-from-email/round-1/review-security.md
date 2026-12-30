VERDICT: PASS

## Required changes

None.

## Suggestions

1. `packages/shared/src/receipt-check.ts:356-359`: the four `.replace` calls in `mentionsRefund` have no `g` flag, so only
   the first of each ignored phrase is blanked. Checked by running it: `mentionsRefund("Refund policy\nx\nRefund policy")` is
   `true`, and `Refund policy | Refund policy Total $5.00` is refused as `refund`. This breaks the spec's "ignoring" rule, but
   it fails safe (a needless warning or refusal, never a missed refund), so it doesn't block on security grounds. Add `g`
   to each, replace with a space rather than `''`, and test a repeated phrase; the present tests use each phrase once.
2. `packages/shared/src/receipt-check.ts:39`: number fragments can be accepted as the amount. `.45 USD` passes for $45.00
   (noted in build.md), and `$1 234.56` passes for $234.56. Refusing a run directly preceded by `.` or `,` closes the first.
   The user still sees the amount before approving, and attaching needs a bank transaction of that exact amount.
3. `packages/shared/src/receipt-check.ts:80`: credits written `($5.00)` or `$5.00-` are not seen as credits and give `ok`.
   The spec only covers a leading minus. Worth adding, or listing under the README's limits.

## What was checked

- Every Qwen-written body was read; the checks, `server/src/receipts.ts`, `applyReceiptChange` and `markSubmitted` line by line.
- **Authorization:** the four `/api/receipts/*` routes need the dashboard token and `/api/agent/submit-receipt` the agent's.
  Tests cover no token and the wrong token (401), with no file changed. No agent tool approves, rejects, attaches or unmatches.
- **Untrusted email:** the server re-reads the email and checks the amount itself. A hostile email can at most get a receipt
  attached to an outflow of the exact amount within the window, or suggested. Merchant and date come from the agent and are
  not verified against the email; the user sees both, and this is within the spec.
- **Injection:** all receipt text is React text (tested with HTML). No path is built from input. Ids are UUIDs or are compared
  with current candidates. Label lookups use `Object.hasOwn`, and the merchant can't be `__proto__`.
- **Privacy:** the body is not stored, only a sha256 that includes it. The subject is cleaned, with links and long numbers masked. The file is
  written through `writeFileAtomic` (0600). Errors are fixed messages or field paths and echo no value; nothing is logged.
- **Integrity:** changes are queued and the duplicate check is repeated inside the queue. Bank files are written only from
  `readBankSources`. A damaged receipts file stops a sync or import before its first write.
- **Denial of service:** the patterns are linear, with 512 KiB hostile inputs tested; open receipts are capped at 100.
- **Dependencies:** none added. No secrets; fixtures are synthetic.
- Ran the receipt test files in shared, server, mcp and web: 7 files, 258 tests passed. The full suite was not rerun.
