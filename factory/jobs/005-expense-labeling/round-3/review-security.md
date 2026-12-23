VERDICT: PASS

## Required changes

None.

## Suggestions

1. `packages/server/src/lookup.ts:42` (`lookupQuery`): digits or amounts that are part of the merchant text itself can
   still be sent. Run against the real function: `PAYPAL *$5.99` is unchanged, `ACME 12/25/2024` becomes `ACME 12/25/`,
   and `Acct 12_34_56_78` and `Acct ending 123` are unchanged. The transaction's own amount, date and account fields are
   never sent, so this matches `rework.md`. But the README and tool description say "never amounts, dates or accounts"
   without this exception. Either also remove currency amounts, slash dates and digits split by `/` or `_`, or mention
   it in the README beside the note about people's names.
2. `packages/server/src/lookup.ts:42`: merchant text is written by outsiders, and SearXNG gives words starting with `!`
   a special meaning (choosing engines, or `!!` for an external redirect). `!!g acme` is sent as it is. Redirects are
   refused, so the effect is small. Removing leading `!` from words would keep the user's engine choice. This comes from
   knowledge of SearXNG; no live service was tried.
3. `packages/server/src/lookup.ts:99` (`searchService`): the promise from `reader.cancel()` is neither awaited nor
   caught. If the timeout fires at that same moment it could reject unhandled, which would stop the server. Very
   unlikely; `reader.cancel().catch(() => {})` closes it.
4. Carried over, optional: the dashboard doesn't show which labels the agent set (`TransactionsSection.tsx`). This
   matters slightly more now that web text can also influence labels.
5. Carried over, optional: `approveRule` in `labeling.ts` would silently store nothing for a hand-made proposal file
   whose merchant is `"__proto__"`. The API can't create one.

## What was checked

- Earlier rounds had no required security changes. `rework.md` is followed: restricted lookup, off by default, no
  service or key chosen, questions in the chat, and the architecture document updated.
- What leaves the computer: `lookupMerchant` compares the text with the cleaned merchants of stored transactions before
  anything is sent, so the agent can't send its own text. Only `q` and `format` are added to the configured address. The
  agent can't choose the address. No token, cookie or financial field is sent.
- `searchService` refuses redirects, has a timeout and a size limit, and returns only cleaned, shortened titles and
  snippets, inside `untrusted`. Service errors are neither shown nor logged.
- `parseLookupUrl` requires https except on this computer, refuses credentials, and never repeats the value.
- The new route needs the agent token; the dashboard token, a missing token, and wrong Host or Origin are refused.
- The other server, MCP and shared function bodies that handle changes were read again; no new problem was found.
- Tests would catch the main mistakes: agent-written text, extra fields, redirects, oversized replies, timeouts, an
  unset address, and requests at startup. They use only a fake service on this computer.
- No dependencies were added, and no secrets or real financial data were found in the diff.
- `npm test`: 42 files and 892 tests passed; the worktree was clean afterwards.

Not tested: a real search service or a real agent. That the agent looks up first, asks when unsure, and ignores
instructions in web text rests on its prompt, not on code. If it is misled, it can still only set agent labels and
suggest rules.
