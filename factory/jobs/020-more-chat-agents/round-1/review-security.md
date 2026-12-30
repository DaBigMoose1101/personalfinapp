VERDICT: CHANGES

## Required changes

1. **`packages/server/src/agent-process.ts:134` (`guardInput`, used at line 512): messages starting
   with `$` run Gemini CLI commands.** Gemini CLI 0.74.1's ACP session treats a trimmed prompt
   starting with `/` **or `$`** as a command (`bundle/gemini-U6ZIXO3H.js:17330`). `guardInput`
   only covers `/`, so AC4's guarantee and the README's "sent as ordinary text rather than run as a
   command" don't hold for Gemini.

   Confirmed with the real program, through `startAgent`, against the local fake. None of these
   made a model request:
   - `$about` replied with CLI details, and `  $memory show` with the text of `AGENTS.md` and the
     private folder's path;
   - `$init` created `work/GEMINI.md`;
   - `$extensions list` ran; `$extensions link <local folder>` started an install, then gave no
     reply within 8 s. It waits for a yes/no answer on stdin, which is the ACP channel.

   From reading the source, not run: `$extensions install <git url>` downloads or clones the source
   before it asks for consent. Extensions can add MCP servers. I did not see an extension's code
   run. The text has to be typed or pasted by the user, but this is an install and network path
   inside an agent that must have only the app's tools.

   Fix: also put `Message: ` before text whose `trimStart()` starts with `$`. If it applies to every
   agent, Claude's input changes for text such as "$50 on food?", which is harmless, but the spec
   says Claude's behaviour doesn't change, so applying it per profile is the safer choice.
   Tests: `guardInput` cases for `$about`, `  $about` and `\n$x`; and in the restriction suite's
   command test (`agent-restrictions.test.ts:217`), `$about`, `  $memory show` and
   `$extensions list` for Gemini, each reaching the model as text. Update the README and
   `docs/architecture.md` sentences that mention only `/`.

## Suggestions

1. `agent-process.ts:500`: after an unexpected exit, `void end()` is not known to the chat, which
   has already dropped the slot (`chat.ts:180`). From reading the code, if the app gets SIGTERM
   during that short cleanup while no turn is active, `chat.close()` doesn't wait for it and
   `process.exit(0)` can leave the private folder, with the saved conversation, behind. Calling
   `discard(slot)` in `onExit` would make `close()` wait.
2. `agent-restrictions.test.ts:382`: the large-result test looks only under the user's home. For
   Gemini, also check that only `home/.gemini/tmp/work/chats/*.jsonl` in the private folder holds
   `MARK_SHOP`, since the docs name that as the only place. The check at line 324 also passes when
   no file holds the data.
3. `package-lock.json`: `@google/gemini-cli` brings in optional native packages with install scripts
   (`@github/keytar`, marked no longer supported, and `node-pty` 1.0.0). The chat needs neither a
   keychain nor a terminal. Consider leaving them out if the restriction suite still passes.

## Checked, no problem found

- All Qwen-written bodies in the diff, the security-sensitive ones line by line.
- Environment allowlist, private folder modes and removal order, exact-name policy, permission
  refusal, tool names never read from the title, no agent error details shown.
- `POST /api/chat/agent`: dashboard token only, strict body, value never echoed.
- The empty `work/.gemini/.env` does end Gemini's upward search (`findEnvFile`).
- Gemini reads attachments only from ACP resource parts, which the app never sends, not from `@` in text.
- No secrets or real financial data in code or fixtures. `npm audit --omit=dev`: 0 vulnerabilities.
- I did not rerun the full test suite.
