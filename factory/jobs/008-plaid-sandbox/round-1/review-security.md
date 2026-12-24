VERDICT: PASS

I read every function body in the diff. I ran the Plaid, bank, main and dashboard bank tests (284 passed).

## Required changes

None.

## Suggestions

1. `packages/server/src/banks.ts:388` (`finishLink`): if the exchange succeeds but saving the token fails, the token is
   dropped and Plaid keeps an active item the app can't use or remove. Harmless in the sandbox. Before production, call
   `/item/remove` in that case.
2. `README.md`, "To start over": deleting `plaid-items.sandbox.json` doesn't revoke access at Plaid. Fine for made-up
   banks, but the production job's docs and disconnect must revoke it.
3. `packages/server/src/plaid-files.ts:31` (`PLAID_ITEMS_FILE`): the app writes this file with mode 0600 but, unlike `.env`,
   doesn't check the mode when reading. If something else loosens it, the user isn't told until the next save. Consider the
   same check before production.
4. `packages/mcp/src/server.ts:18`: the comment still says the notice says "Sample data". Update it, and note that the
   "made up" wording must change before real data is served.

## Checked

- **Routes:** all four need the dashboard token, after the Host and Origin checks. The agent's token gets 401 and is tested.
  Bodies are limited to 256 KB and must be `{}`; input is never echoed; replies are `no-store`.
- **Secrets:** keys come only from the mode-checked `.env`, checked on the open handle. Keys and tokens go only to the fixed
  sandbox address, in headers or the body, with redirects refused. `PlaidError` has a fixed message, a filtered code and no
  cause. `BankState` is built field by field without tokens. Nothing new is logged. Marker tests cover replies, output and
  data files.
- **Stored files:** the items file is written atomically with mode 0600, outside the data directory and the repository.
- **Untrusted data:** Plaid ids are restricted by pattern and dates are validated before they reach file names. Bank and
  merchant text reaches agents only through the existing `untrusted` fields.
- **Dashboard:** bank names and errors are React text. The link must be `https:` on `plaid.com` or a subdomain, tested with
  lookalike hosts and `javascript:`, and opens with `noopener noreferrer`. The Content-Security-Policy is unchanged.
- **Dependencies and fixtures:** no new dependency, and no real keys or financial data in the diff.
