target: packages/web/src/EmailSection.tsx
markers: inbox-row, email-section

## Current code

```ts
// FACTORY:BEGIN inbox-row
/**
 * One inbox, as <li> holding:
 * - <p className="merchant">{inbox.name}</p>
 * - <p className="note">{inbox.address}</p>
 * - <p className="note">{STATUS_WORDS[inbox.status]}</p>
 * - <p className="note">: `Last checked ${formatDateTime(inbox.checkedAt)}`, or "Never checked"
 *   when checkedAt is null (one text node).
 * - only when onRemove is given: <button type="button" aria-label={`Remove ${inbox.name}`}>Remove
 *   </button>. A click does not remove: it shows, in place of the button,
 *   <div className="bank-confirm" role="group" aria-label={`Remove ${inbox.name}?`}> with
 *   <p>Remove this inbox from the app? Also revoke the app password at your email provider.</p>,
 *   then <div className="bank-actions"> holding exactly
 *   <button type="button" aria-disabled={busy}>Remove inbox</button> (when busy, a click does
 *   nothing and the confirmation stays open; otherwise it calls onRemove() once and closes it) and
 *   <button type="button">Keep it</button> (closes it). No window.confirm.
 * Focus: opening the confirmation focuses "Keep it"; "Keep it" returns focus to "Remove".
 * Nothing takes focus on first render. `busy` defaults to false.
 */
export function InboxRow({
  inbox,
  onRemove,
  busy = false,
}: {
  inbox: EmailInbox;
  onRemove?: () => void;
  busy?: boolean;
}): ReactElement {
  const [confirming, setConfirming] = useState(false);

  return (
    <li>
      <p className="merchant">{inbox.name}</p>
      <p className="note">{inbox.address}</p>
      <p className="note">{STATUS_WORDS[inbox.status]}</p>
      <p className="note">
        {inbox.checkedAt == null
          ? "Never checked"
          : `Last checked ${formatDateTime(inbox.checkedAt)}`}
      </p>
      {onRemove != null &&
        (confirming ? (
          <div className="bank-confirm" role="group" aria-label={`Remove ${inbox.name}?`}>
            <p>Remove this inbox from the app? Also revoke the app password at your email provider.</p>
            <button type="button" onClick={() => { onRemove(); setConfirming(false); }}>
              Remove inbox
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        ) : (
          <button type="button" aria-label={`Remove ${inbox.name}`} onClick={() => setConfirming(true)}>
            Remove
          </button>
        ))}
    </li>
  );
}
// FACTORY:END inbox-row

// FACTORY:BEGIN email-section
/**
 * const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision).
 * <section className="email" aria-labelledby="email-heading">, in order:
 * - <h2 id="email-heading" tabIndex={-1} ref={headingRef}>Email</h2>
 * - <p className="note">Connect a separate address that you use only for receipts, not your
 *   personal inbox. The agent can read every message in it.</p>
 * - <p className="note">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>
 *   (each note is one line of text with single spaces)
 * - email?.setup: <p className="banks-setup">{email.setup}</p>
 * - when email is loaded and email.sample: <p className="note">Sample mode shows a made-up inbox.
 *   Start the app with your real banks or the Plaid sandbox to connect yours.</p>
 * - else when email is loaded and setup is null: <ConnectForm busy={busy} onConnect={connect} />
 * - problem: <p role="alert" className="banks-error">{problem}</p>
 * - inboxes, when any: <ul className="rules"> of <InboxRow key={id} inbox={inbox}
 *   busy={busy} onRemove={sample or setup ? undefined : <handler>} />, where the handler calls
 *   remove(inbox.id) and then headingRef.current?.focus() (the row is about to go), then
 *   <button type="button" aria-disabled={email.checking || busy}>Check</button>, whose click
 *   calls check() only when neither.
 * - when email.checking: <p role="status">Checking...</p>
 */
export function EmailSection({
  token,
  onLocked,
  revision,
}: {
  token: string;
  onLocked: () => void;
  revision?: number;
}): ReactElement {
  const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision);

  return (
    <section className="email" aria-labelledby="email-heading">
      <h2 id="email-heading">Email</h2>
      <p className="note">Connect a separate address that you use only for receipts, not your personal inbox. The agent can read every message in it.</p>
      <p className="note">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>
      {email?.setup != null && (
        <p className="banks-setup">{email.setup}</p>
      )}
      {email != null && email.sample && (
        <p className="note">Sample mode shows a made-up inbox. Start the app with your real banks or the Plaid sandbox to connect yours.</p>
      )}
      {email != null && !email.sample && email.setup == null && (
        <ConnectForm busy={busy} onConnect={connect} />
      )}
      {problem != null && (
        <p role="alert" className="banks-error">{problem}</p>
      )}
      {email != null && email.inboxes.length > 0 && (
        <>
          <ul className="rules">
            {email.inboxes.map((inbox) => (
              <InboxRow
                key={inbox.id}
                inbox={inbox}
                onRemove={email.sample || email.setup != null ? undefined : () => remove(inbox.id)}
              />
            ))}
          </ul>
          <button type="button" aria-disabled={email.checking || busy} onClick={() => {
            if (!email.checking && !busy) check();
          }}>
            Check
          </button>
        </>
      )}
      {email != null && email.checking && (
        <p role="status">Checking...</p>
      )}
    </section>
  );
}
// FACTORY:END email-section
```

## Failures, diagnosis and fixes
Follow the updated doc comments.
inbox-row:
1. Wrap the "Remove inbox" and "Keep it" buttons in <div className="bank-actions">.
2. "Remove inbox" has aria-disabled={busy}; its onClick returns at once when busy, else calls onRemove() and setConfirming(false).
3. Keep refs to the "Keep it" and "Remove" buttons and a ref flag `returning`. A useEffect on [confirming] focuses "Keep it" when confirming is true, and focuses "Remove" when it is false and returning.current is true (then resets it). "Keep it" sets returning.current = true before setConfirming(false). Nothing is focused on first render.
email-section:
4. const headingRef = useRef<HTMLHeadingElement>(null); give the h2 ref={headingRef} and tabIndex={-1}.
5. Pass busy={busy} to each InboxRow. Its onRemove handler (still undefined for sample or setup) calls void remove(inbox.id) and then headingRef.current?.focus().

## Context
`useRef` and `useEffect` are already imported.

## Tests
packages/web/src/email.test.tsx, describe 'removing (round 1)' and the existing InboxRow/EmailSection tests

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
