ESCALATE

The code does what the spec asks and every check passed. I found no blocking defect and recommend no rework. I escalate
because this job stores a new kind of powerful credential and sends a new kind of private data to the AI provider. A
person should accept those risks, not me.

## Question for the human

Do you accept these three risks, so that this can merge?

1. **App password in plain text.** A connected inbox's app password is kept in a user-only file in
   `~/.config/personalfinapp`. The app only reads mail, but the password itself lets whoever has it read, change and delete
   mail, and usually send it. For a receipts-only Gmail account the exposure is that account's mail.
2. **Email text goes to Anthropic or Google.** Links and long numbers are masked; names, addresses and the rest are not.
   Anyone can send mail to that inbox, and hidden instructions could mislead the agent into wrong labels, charts or
   suggestions. It has no tool that sends mail, moves money or browses the web.
3. **A new dependency with open advisories.** `npm audit --omit=dev` reports 3 high findings, all from `domutils` 3.2.2, which
   `html-to-text` brings in. I found no use of the affected functions in our conversion, input size is limited, and my
   hostile inputs took under 0.1 s. No compatible fix exists yet.

If yes, merge as is. Merging alone connects nothing: the default is sample mode with made-up mail, and an inbox needs
sandbox or production mode plus the user's own app password.

In favor: the job context says the user asked for this, chose whole-inbox search after being told where the text goes, and
plans a separate receipts-only Gmail address. I found no record that they were asked about points 1 (plain-text storage) or 3.

## Qwen counts (from build.md)

44 functions: 24 passed with no patch, 20 were patched, 0 fell back to Claude. `functions.json` agrees. `mask-links` got three
patches, one over the limit of two, which `build.md` discloses.

## Checks

1. **Reviews: pass.** All four files in `round-3/` start with `VERDICT: PASS`. Both items in `rework.md` are in the code, with tests.
2. **Tests: pass.** I ran `npm test` at 3b7c228: exit 0, type check clean, 128 files, 3066 tests. `npm run build` also
   succeeds. `git status --short` was empty before and after.
3. **Acceptance criteria: met**, from reading the main server, web and MCP code and the docs. For the tests I read the
   read-only and injected-email ones in full and most others by name only.
   - AC1: exact versions. I ran `npm ci` only as a dry run, which succeeded. The builder reports a full run before review.
   - AC2, AC3: `INBOX` is opened read-only, fetches use `BODY.PEEK`, the four hosts are fixed, and certificates are checked.
   - AC4, AC5: saved only after a successful sign-in. Errors are fixed messages, and logging is off and tested.
   - AC6 to AC9: search, reading, limits, deadline and closing follow the spec. I also ran the spec's cleaning examples.
   - AC10 to AC13: tokens are separate, there are 24 tools, and none of them connects, checks or removes an inbox. The restriction
     tests cover Claude and Gemini.
   - AC14, AC15: the dashboard section and all listed docs are there, with steps for all four providers.
4. **Merge: clean.** `git merge-tree --write-tree main factory/021-email-inboxes` exits 0.
5. **Scope: pass.** I found nothing the spec doesn't call for. Small extras, such as focus handling and refusing to save an
   inbox removed during its sign-in, came from the reviews.

## Untested at merge

- Any real email provider, Gmail included. All tests use a fake IMAP server.
- The Email section in a real browser.

## Known minor issues

- In a very small timing window, a refused sign-in may show no message in the dashboard.
- Links without `https://` on IP addresses or `xn--` domains, and card numbers split by dots, are not masked. The spec's
  wording allows this; it is worth a backlog entry.
- A refused or unreachable inbox looks the same as a working one apart from the words.
