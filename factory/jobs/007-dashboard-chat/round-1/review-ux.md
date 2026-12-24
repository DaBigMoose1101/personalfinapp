VERDICT: CHANGES

## Required changes

1. `packages/web/src/chat.ts:180` (the `send` function, "error" branch): a failed send only calls `setProblem`. It starts no retry or poll, although the spec says "A failed request sets `problem` ... and polling retries every 2 seconds". When the chat looks idle, nothing ever refreshes it.
   - Second tab: tab B loaded before tab A sent. Sending in B shows "Claude is still answering. Wait, or press Stop.", but B has no Stop button and never learns when the answer ends. The message stays until the user sends again or reloads.
   - Lost reply: the server accepted the message but the reply failed. B shows "The app isn't running", the answer never appears, and sending again gives the dead end above.
   - Fix: treat the error result like the other requests, so that it sets `problem` and schedules `loadChat` after `CHAT_RETRY_MS` (the poll then shows the real state and Stop). If the 409 text should stay readable, do not let the first successful poll clear it at once while the state is `working`; showing Stop is what matters. Add a test for a 409 send on an idle-looking chat.

2. `packages/web/src/ChatSection.tsx:126-131` and `:138-140`: Stop and New chat remove themselves from the page (Stop when the turn ends, New chat when the messages empty), so keyboard and screen reader users lose focus to the document body. This also happens when an answer finishes while focus is on Stop.
   - Fix: keep a ref to the textarea and focus it when Stop or New chat is activated, and when the working block disappears while it holds focus. Add a test that `document.activeElement` is the textarea after each button.

## Suggestions

- `ChatSection.tsx:138`: New chat erases the conversation at once, it cannot be recovered, and the button sits next to Send. It is not a financial record, so this does not block, but a confirm step or more separation would help.
- `ChatSection.tsx:92-97`: `text === sentText` compares two values from the same render, so it is always true. Anything typed while the send is in flight is erased. Use `setText((now) => (now === sentText ? "" : now))`.
- Stop gives no feedback for up to 5 seconds while the status stays `working`. Show "Stopping..." or mark the button `aria-disabled` after the press.
- New chat can take up to 30 seconds during a slow startup (build.md). Nothing says it is in progress when the chat was already idle.
- `ChatSection.tsx:9-20`: the tool line appears when the call starts, so "Saved a chart" or "Labeled transactions" shows even if the call fails. Neutral wording such as "Saving a chart" would not claim success.
- Empty state: before the first message the log is an empty bordered box. A short example question would help the user start.
- `ChatLog`: if the user had scrolled to the top and then pressed New chat, `atEnd` can stay false, so the new conversation does not follow new text. Set it back to true when `messages` is empty.
- `ChatSection.tsx:127`: the `role="status"` element is inserted together with its text, which some screen readers do not announce. Keep the region mounted and change only its content.
- `maxLength` silently cuts a long paste at 4000 characters. A counter or a note near the limit would help.
