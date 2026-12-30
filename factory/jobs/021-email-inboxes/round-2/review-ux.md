VERDICT: PASS

**Required changes**

None.

Round 1 points, all fixed (checked in the code and in the new tests in `packages/web/src/email.test.tsx`; I did not run the tests or look in a browser):

1. "Remove inbox" while busy: it now has `aria-disabled`, a click does nothing and the confirmation stays open (`EmailSection.tsx:74-82`, `busy` passed at line 233).
2. Focus: "Keep it" is focused when the confirmation opens, "Remove" after keeping, and the "Email" heading after removing (`EmailSection.tsx:48-55`, 234-237).
3. The two buttons are wrapped in `.bank-actions` (`EmailSection.tsx:71`), which has a gap.

**Suggestions** (non-blocking, still open from round 1)

- `ConnectForm`: show a `role="status"` "Connecting..." line while signing in, which can take 8 seconds.
- `ConnectForm` note: point to the README section with the app password steps for each provider.
- Turn "Invalid input: password" and "Invalid input: address" into "Check the app password" and "Check the email address" in the form.
- `STATUS_WORDS.unreachable`: add the next step, "Press Check to try again."
