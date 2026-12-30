VERDICT: PASS

**Required changes**

None.

**Suggestions** (non-blocking)

1. `packages/web/src/chat.ts` (useChat: an idle chat is not polled) and `ChatSection.tsx:187-188`: with two tabs open, if tab B picks Gemini, tab A still says "Ask Claude ... sent to Anthropic", and its next message goes to Google. The reply then updates the labels, after the data has been sent. Possible fix: send the shown agent with the message and have the server refuse a mismatch, or reload the chat state when the tab regains focus.
2. `packages/server/src/agent-profiles.ts:203`: every 403 is reported as "Gemini isn't signed in. Set GEMINI_API_KEY ...". A 403 can also mean a valid key without permission for the API or region, so a user who already set the key gets little to act on. A wording such as "isn't set, or Google refused it" in the README or the message would help (the message text is fixed by the spec).
3. `packages/web/src/chat.ts` (select): a refused change shows its alert only until the retry 2 s later clears `problem`. Send, Stop and New chat already behave this way.

Checked and fine: the picker is a labeled native select, disabled while loading, while working and with messages, with a visible linked hint. "New chat" is the way out after a missing-key error. Heading, privacy note, author name, working line and error messages follow the agent. Not tried in a real browser.
