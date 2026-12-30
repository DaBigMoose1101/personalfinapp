VERDICT: PASS

## Required changes

None.

## Suggestions

1. `README.md`, "Up to 5 inboxes can be connected... Nothing of the mail is saved": true for the app and its chat, but an
   agent the user starts in a terminal normally keeps its own transcript, which would hold the email text. Say so there.
2. `packages/server/src/mime-text.ts` `htmlToPlain` (`maxDepth: 200`): deeper HTML becomes "..." while `cut` stays false
   (confirmed with 250 nested `<div>`), so the agent is told it has the whole message. The spec says anything left out sets
   `cut`. A sender could hide the real content this way.
3. `packages/shared/src/email-text.ts` `maskLinks`: some addresses without a scheme keep their query, so a token in one
   reaches the AI provider: `1.2.3.4/reset?tok=1`, `shop.xn--p1ai/x?t=1`, `shop.example./x?t=1`. This follows the spec's
   wording, and links with `https://` are masked. Accepting IP addresses, `xn--` labels and a trailing dot would close it.
4. `packages/shared/src/email-text.ts` `maskEmailNumbers`: card numbers split by dots, en dashes or " - "
   (`4111.1111.1111.1111`) are not masked. This also follows the spec ("single spaces or hyphens").
5. `packages/server/src/mime-text.ts` `decodeBytes`: the hex check starts after the spaces skipped for a soft line break, so
   `= 41` decodes to `A`; the contract is only `=XX`. Check the two characters right after `=`. Only malformed mail is
   affected, but it silently changes text, and no test covers it.
6. `packages/server/src/email.ts` `connect`: if an inbox is removed while a reconnect of the same address is still signing
   in, the reconnect saves it again, with its password. Only the user can cause this, and the inbox shows in the list.
7. AC5: no test captures console output during a refused sign-in. I read imapflow's logger: with `logger: false` and
   `emitLogs: false` nothing reaches the console. A console spy in the echoing-server test would guard later upgrades.

## What was checked

- **Function bodies:** read all of them, the security-sensitive ones line by line. Read the server, shared and MCP email
  tests; only skimmed `web/src/email.test.tsx` and did not read `sample-mail.test.ts`. Ran eight of the email test files:
  221 tests pass. Did not run the full suite or the agent restriction tests; read the latter's diff only.
- **Sign-in and TLS:** hosts are fixed, no request, file or environment variable can name one, TLS 1.2 or newer with
  `rejectUnauthorized: true`. An untrusted certificate fails before sign-in.
- **Read-only:** `EXAMINE` and `BODY.PEEK` only, checked by the recorded commands of the fake server.
- **Password:** mode 0600 through an atomic write, refused when others can read the file, absent from state, replies and
  errors (caught errors are replaced with fixed messages, no cause). In the browser it is only in component state and the
  request body.
- **Authorization:** both route groups come after the Host and Origin checks; each token is refused on the other group.
  No agent tool or route connects, checks or removes an inbox, and the agent's inbox list has no address.
- **Injection:** control characters are refused in search terms, the address and the password; message ids are digits only;
  the dashboard shows everything as React text.
- **Hostile mail:** timed 512 KiB inputs (repeated tags in one part and in ten, and repeated link, digit and `=` patterns)
  through the cleaning, HTML and quoted-printable code. The slowest took about 0.12 seconds.
- **Dependencies:** `imapflow` 2.15.3 and `html-to-text` 10.0.1 are pinned, and every added lockfile entry I listed
  resolves to registry.npmjs.org. `npm audit --omit=dev` reports 3 high, all from `domutils`. In the installed code only
  `htmlparser2` imports it, for `getFeed` and a re-export, and `html-to-text` does not, so the conversion doesn't reach the
  affected functions. The accepted risk in `docs/security-check.md` is reasonable; upgrade when `html-to-text` allows it.
- **Test certificate key:** test-only, for 127.0.0.1, and nothing outside the tests trusts it.
