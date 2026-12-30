# patch EmailSection.tsx.patch-1

target: packages/web/src/EmailSection.tsx
markers: email-section

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `EmailSection` component in `packages/web/src/EmailSection.tsx`.
The issue is that in sample mode, the `ConnectForm` is being rendered instead of the note about sample mode.
The fix instruction says: "Render ConnectForm only when email != null && !email.sample && email.setup == null."

Current code for that part:
```tsx
      {email != null && email.setup == null && (
        <ConnectForm busy={busy} onConnect={connect} />
      )}
```

I need to change it to:
```tsx
      {email != null && !email.sample && email.setup == null && (
        <ConnectForm busy={busy} onConnect={connect} />
      )}
```

Let's verify the rest of the code matches the doc comment and constraints.
The doc comment says:
"- email?.setup: <p className="banks-setup">{email.setup}</p>
- when email is loaded and email.sample: <p className="note">Sample mode shows a made-up inbox.
 *   Start the app with your real banks or the Plaid sandbox to connect yours.</p>
 * - else when email is loaded and setup is null: <ConnectForm busy={busy} onConnect={connect} />"

So the condition for `ConnectForm` should indeed be `email != null && !email.sample && email.setup == null`.

I will write the corrected function using `write_function`.
The marker is `email-section`.

Let's construct the full function body.

```tsx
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

Wait, the prompt says "Keep the doc comment as it is." and "Write TypeScript that passes strict type checking."
I'll just output the function exactly as requested.

Let's double check the fix instruction:
"1. Render ConnectForm only when email != null && !email.sample && email.setup == null."

The change is minimal and precise. I will call `write_function`.
No extra exploration needed.
Proceeding. 
One minor thing: the prompt says `email.setup != null` in the condition for `ConnectForm` replacement, which matches the original `email.setup == null`. I'll keep it exactly as `email.setup == null` but add `!email.sample &&`.

Code to write:
```tsx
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
      {email != null && !email.sample && email.setup == null && (
        <ConnectForm busy={busy} onConnect={connect} />
      )}
      {problem != null && (
        <p role="alert" className="banks-error">{problem}</p>
      )}
      {email != null && email.inboxes.length > 0 && (
       

### Tool write_function

```
{"marker":"email-section","code":"/**\n * const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision).\n * <section className=\"email\" aria-labelledby=\"email-heading\">, in order:\n * - <h2 id=\"email-heading\">Email</h2>\n * - <p className=\"note\">Connect a separate address that you use only for receipts, not your\n *   personal inbox. The agent can read every message in it.</p>\n * - <p className=\"note\">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>\n *   (each note is one line of text with single spaces)\n * - email?.setup: <p className=\"banks-setup\">{email.setup}</p>\n * - when email is loaded and email.sample: <p className=\"note\">Sample mode shows a made-up inbox.\n *   Start the app with your real banks or the Plaid sandbox to connect yours.</p>\n * - else when email is loaded and setup is null: <ConnectForm busy={busy} onConnect={connect} />\n * - problem: <p role=\"alert\" className=\"banks-error\">{problem}</p>\n * - inboxes, when any: <ul className=\"rules\"> of <InboxRow key={id} inbox={inbox}\n *   onRemove={sample or setup ? undefined : () => remove(inbox.id)} />, then\n *   <button type=\"button\" aria-disabled={email.checking || busy}>Check</button>, whose click\n *   calls check() only when neither.\n * - when email.checking: <p role=\"status\">Checking...</p>\n */\nexport function EmailSection({\n  token,\n  onLocked,\n  revision,\n}: {\n  token: string;\n  onLocked: () => void;\n  revision?: number;\n}): ReactElement {\n  const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision);\n\n  return (\n    <section className=\"email\" aria-labelledby=\"email-heading\">\n      <h2 id=\"email-heading\">Email</h2>\n      <p className=\"note\">Connect a separate address that you use only for receipts, not your personal inbox. The agent can read every message in it.</p>\n      <p className=\"note\">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>\n      {email?.setup != null && (\n        <p className=\"banks-setup\">{email.setup}</p>\n      )}\n      {email != null && email.sample && (\n        <p className=\"note\">Sample mode shows a made-up inbox. Start the app with your real banks or the Plaid sandbox to connect yours.</p>\n      )}\n      {email != null && !email.sample && email.setup == null && (\n        <ConnectForm busy={busy} onConnect={connect} />\n      )}\n      {problem != null && (\n        <p role=\"alert\" className=\"banks-error\">{problem}</p>\n      )}\n      {email != null && email.inboxes.length > 0 && (\n        <>\n          <ul className=\"rules\">\n            {email.inboxes.map((inbox) => (\n              <InboxRow\n                key={inbox.id}\n                inbox={inbox}\n                onRemove={email.sample || email.setup != null ? undefined : () => remove(inbox.id)}\n              />\n            ))}\n          </ul>\n          <button type=\"button\" aria-disabled={email.checking || busy} onClick={() => {\n            if (!email.checking && !busy) check();\n          }}>\n            Check\n          </button>\n        </>\n      )}\n      {email != null && email.checking && (\n        <p role=\"status\">Checking...</p>\n      )}\n    </section>\n  );\n}"}
```

→

```
OK: wrote 71 lines between the email-section markers; all functions written
```

## Stopped: every marker written
