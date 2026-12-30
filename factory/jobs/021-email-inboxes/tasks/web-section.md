target: packages/web/src/EmailSection.tsx
markers: inbox-row, connect-form, email-section

## Functions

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
 *   <button type="button">Remove inbox</button> (calls onRemove() once and closes the
 *   confirmation) and <button type="button">Keep it</button> (closes it). No window.confirm.
 */
export function InboxRow({ inbox, onRemove }: { inbox: EmailInbox; onRemove?: () => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END inbox-row

// FACTORY:BEGIN connect-form
/**
 * <form className="email-form"> (submit is prevented) with:
 * - <label>Provider <select> with one <option value={id}>{label}</option> per EMAIL_PROVIDERS
 * - <label>Email address <input type="email" autoComplete="off" required>
 * - <label>App password <input type="password" autoComplete="off" required>
 * - <button type="submit" aria-disabled={busy}>Connect</button> (never `disabled`)
 * followed, outside the labels, by <p className="note">Use an app password made at your email
 * provider, not your normal password.</p> (the form and the note in a fragment).
 * On submit: nothing when busy or the address or password is empty; else
 * ok = await onConnect({ provider, address, password }), and when ok clear the password and the
 * address. On failure both stay. The password is kept only in this component's state: never
 * in storage, a URL or a log. The provider starts as "gmail".
 */
export function ConnectForm({
  busy,
  onConnect,
}: {
  busy: boolean;
  onConnect: (fields: ConnectFields) => Promise<boolean>;
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END connect-form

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
  throw new Error("not implemented");
}
// FACTORY:END email-section
```

## Context
EmailInbox, EMAIL_PROVIDERS: packages/shared/src/email.ts. useEmail and ConnectFields: packages/web/src/email.ts. STATUS_WORDS is above the stubs. packages/web/src/BanksSection.tsx shows the style. The new CSS classes email-form and email exist.

## Tests
packages/web/src/email.test.tsx: describe InboxRow, ConnectForm, EmailSection, the dashboard.

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. Never dangerouslySetInnerHTML.
