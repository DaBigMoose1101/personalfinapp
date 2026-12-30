target: packages/web/src/EmailSection.tsx
markers: email-section

## Current code

```ts
// FACTORY:BEGIN email-section
/**
 * const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision).
 * <section className="email" aria-labelledby="email-heading">, in order:
 * - <h2 id="email-heading">Email</h2>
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
 *   onRemove={sample or setup ? undefined : () => remove(inbox.id)} />, then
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
      {email != null && email.setup == null && (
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
```
"shows the made-up inbox and a note instead of the form in sample mode": the form is rendered
```
1. Render ConnectForm only when email != null && !email.sample && email.setup == null.

## Context


## Tests
packages/web/src/email.test.tsx: describe EmailSection.

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
