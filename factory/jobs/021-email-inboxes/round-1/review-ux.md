VERDICT: CHANGES

**Required changes**

1. `packages/web/src/EmailSection.tsx:47` (with `packages/web/src/email.ts:171-172`): "Remove inbox" can silently do nothing. While another action is in flight (a connect can take 8 seconds), `remove()` returns early, but the button still calls `onRemove()` and closes the confirmation. The user gets no message and can reasonably think the inbox and its stored password are gone. Fix: pass `busy` to `InboxRow`, give "Remove inbox" `aria-disabled={busy}`, and while busy do nothing on click and keep the confirmation open. Add a test that confirms removal during a pending connect.

2. `packages/web/src/EmailSection.tsx:43-58` (and the `<InboxRow>` use at line 182): keyboard focus is lost in the remove flow. "Remove" unmounts when the confirmation appears, "Keep it" unmounts the confirmation, and "Remove inbox" eventually unmounts the row. Each time focus drops to the document body, and a screen reader is not told that a confirmation opened. Fix it as `BanksSection.tsx` (`ConnectConfirm`) does: move focus into the confirmation when it opens (to "Keep it" or a focusable label), return it to "Remove" after "Keep it", and after removal move it to a stable target such as the "Email" heading with `tabIndex={-1}`.

3. `packages/web/src/EmailSection.tsx:45-53`: "Remove inbox" and "Keep it" are adjacent siblings with no wrapper and no whitespace in the JSX, so they render touching each other, with the destructive one first. Fix: wrap them in `<div className="bank-actions">`, as the bank confirmation does.

**Suggestions**

- `EmailSection.tsx` `ConnectForm`: signing in can take up to 8 seconds and the only sign is a dimmed button. A `role="status"` line "Connecting..." would match "Checking..." and "Syncing...".
- `EmailSection.tsx` `ConnectForm` note: say where the setup steps are ("Steps for each provider are in the README under 'Let the agent search your receipt email'"). Someone who has not made an app password has no pointer from the dashboard.
- `email-api.ts` `applyEmailRequest`: a bad paste shows "Invalid input: password" or "Invalid input: address" in the dashboard (the spec's wording). The form could turn these into "Check the app password" or "Check the email address".
- `EmailSection.tsx` `STATUS_WORDS.unreachable`: add the next step, for example "Couldn't reach the provider. Press Check to try again."
