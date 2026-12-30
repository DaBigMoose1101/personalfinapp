// The "Email" section: the read-only inboxes the agent can search. Addresses and errors are only
// ever React children or attribute values, never HTML.
import { EMAIL_PROVIDERS, type EmailInbox, type EmailProviderId, type InboxStatus } from "@finapp/shared/email";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useEmail, type ConnectFields } from "./email.ts";
import { formatDateTime } from "./format.ts";

const STATUS_WORDS: Record<InboxStatus, string> = {
  unchecked: "Not checked yet",
  ok: "Working",
  refused: "Sign-in refused. Connect it again with a new app password.",
  unreachable: "Couldn't reach the provider",
};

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
  const keepRef = useRef<HTMLButtonElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);

  useEffect(() => {
    if (confirming && keepRef.current) {
      keepRef.current.focus();
    } else if (!confirming && returning.current && removeRef.current) {
      removeRef.current.focus();
      returning.current = false;
    }
  }, [confirming]);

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
            <div className="bank-actions">
              <button
                type="button"
                aria-disabled={busy}
                onClick={() => {
                  if (busy) return;
                  onRemove();
                  setConfirming(false);
                }}
              >
                Remove inbox
              </button>
              <button
                type="button"
                ref={keepRef}
                onClick={() => {
                  returning.current = true;
                  setConfirming(false);
                }}
              >
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            ref={removeRef}
            aria-label={`Remove ${inbox.name}`}
            onClick={() => setConfirming(true)}
          >
            Remove
          </button>
        ))}
    </li>
  );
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
  const [provider, setProvider] = useState<EmailProviderId>("gmail");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || address === "" || password === "") return;
    const ok = await onConnect({ provider, address, password });
    if (ok) {
      setAddress("");
      setPassword("");
    }
  };

  return (
    <>
      <form className="email-form" onSubmit={submit}>
        <label>
          Provider
          <select value={provider} onChange={(e) => setProvider(e.target.value as EmailProviderId)}>
            {EMAIL_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Email address
          <input type="email" autoComplete="off" required value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <label>
          App password
          <input type="password" autoComplete="off" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button type="submit" aria-disabled={busy}>
          Connect
        </button>
      </form>
      <p className="note">Use an app password made at your email provider, not your normal password.</p>
    </>
  );
}
// FACTORY:END connect-form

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
  const headingRef = useRef<HTMLHeadingElement>(null);

  return (
    <section className="email" aria-labelledby="email-heading">
      <h2 id="email-heading" tabIndex={-1} ref={headingRef}>Email</h2>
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
                busy={busy}
                onRemove={email.sample || email.setup != null ? undefined : () => {
                  void remove(inbox.id);
                  headingRef.current?.focus();
                }}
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
