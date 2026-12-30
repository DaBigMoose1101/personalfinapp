target: packages/web/src/BanksSection.tsx
markers: slot-count, connect-confirm, bank-link, banks-section

## Functions
```ts
// FACTORY:BEGIN slot-count
/**
 * How many of Plaid's permanent slots are used. A fragment of:
 * - <p className="note"> with exactly "<used> of <limit> connection slots used." as ONE text node
 *   (a template string), for example "0 of 10 connection slots used.";
 * - only when used >= limit: <p className="note">Plaid will refuse another bank unless you have
 *   upgraded your plan.</p> (one line of text, single spaces).
 */
export function SlotCount({ slots }: { slots: SlotUse }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END slot-count

// FACTORY:BEGIN connect-confirm
/**
 * The warning before a slot is spent. <div className="bank-confirm" role="group"
 * aria-labelledby="bank-confirm-heading"> with, in order:
 * - <h3 id="bank-confirm-heading" tabIndex={-1}>Before you connect</h3>, focused once when the
 *   block appears (useRef and useEffect with [] dependencies);
 * - three <p>, each one line of text exactly:
 *   "Connecting a bank uses one slot for good. Removing the bank later doesn't give it back."
 *   "Don't pick a bank that is already connected: it would use a slot and be refused."
 *   "The app asks for up to 730 days of history. This can't be changed later, and older
 *   transactions can take a while to arrive." (single space between the sentences);
 * - <div className="bank-actions"> with <button type="button">Use a slot and continue</button>
 *   (onContinue) and <button type="button">Not now</button> (onCancel).
 * Calls nothing by itself.
 */
export function ConnectConfirm({
  onContinue,
  onCancel,
}: {
  onContinue: () => void;
  onCancel: () => void;
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END connect-confirm

// FACTORY:BEGIN bank-link
/**
 * The open Plaid page. <div className="bank-link"> with, in order:
 * - only when signInName is not null: <p>{`Sign in to ${signInName} on Plaid's page.`}</p>;
 * - <a href={url} target="_blank" rel="noopener noreferrer">Continue to Plaid</a>;
 * - <p>Finish in the Plaid tab, then come back here.</p>;
 * - only when warnStay: <p>After you sign in at Plaid, don't press Cancel or stop the app until the
 *   bank appears here.</p> (one line of text, single spaces);
 * - <button type="button">Cancel</button> (onCancel).
 * signInName is bank text: only ever a React child, never HTML.
 */
export function BankLink({
  url,
  signInName,
  warnStay,
  onCancel,
}: {
  url: string;
  signInName: string | null;
  warnStay: boolean;
  onCancel: () => void;
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END bank-link

// FACTORY:BEGIN banks-section
/**
 * <section className="banks" aria-labelledby="banks-heading"> with, in order:
 * - <h2 id="banks-heading">Banks</h2>
 * - from {banks, problem, connect, cancel, sync, signIn} = useBanks(token, onLocked, revision);
 *   while banks is null only the heading and the problem alert are shown.
 * - when banks.setup: <p className="banks-setup">{banks.setup}</p> and no buttons at all (no
 *   "Sign in again", no slot count, no confirm block).
 *   Else, when banks.slots: <SlotCount slots={banks.slots} />; then <div className="bank-actions">
 *   with <button type="button">Connect a bank</button> (it has the ref connectButtonRef) and,
 *   only when banks.banks has an item, <button type="button">Sync</button>. Both have
 *   aria-disabled={banks.status !== "idle"} (never the `disabled` attribute) and their click does
 *   nothing while not idle.
 *   "Connect a bank": with banks.slots null, calls connect(). With slots set it sends nothing and
 *   sets the state `confirming` (useState(false)) to true. "Sync" sets confirming false and calls
 *   sync().
 * - when confirming, banks.setup is null, banks.slots is set and banks.status is "idle":
 *   <ConnectConfirm onContinue={...} onCancel={...} />. onContinue: setConfirming(false),
 *   connect() (once), and focus connectButtonRef.current. onCancel: setConfirming(false) and focus
 *   connectButtonRef.current; no request.
 * - when banks.linkUrl: <BankLink url={banks.linkUrl} signInName={name or null}
 *   warnStay={banks.slots != null && banks.signInBankId == null} onCancel={...} />, where
 *   signInName is the name in banks.banks of the bank with id banks.signInBankId (null when
 *   signInBankId is null) and onCancel calls cancel() and focuses connectButtonRef.current.
 * - when banks.status is "syncing": <p role="status">Syncing...</p>
 * - <p role="alert" className="banks-error"> for banks.error, and one for `problem`, each only when
 *   not null.
 * - when banks.banks has an item: <ul className="rules"> with, for each,
 *   <BankRow key={bank.id} bank={bank} idle={banks.status === "idle"}
 *   onSignIn={banks.setup ? undefined : () => signIn(bank.id)} />.
 */
export function BanksSection({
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
// FACTORY:END banks-section
```

## Context
Your context is small: read only what you need, not whole large files.
SlotUse is `{ used: number; limit: 10 }`, BankState is in packages/shared/src/banks.ts. useBanks is in packages/web/src/banks.ts. useEffect, useRef, useState are imported. BankRow is above in packages/web/src/BanksSection.tsx. Styles already exist for the class names in the doc comments.

The previous version of `banks-section` (before this change; adapt it to the new doc comment above):
```ts
/**
 * <section className="banks" aria-labelledby="banks-heading"> with, in order:
 * - <h2 id="banks-heading">Banks</h2>
 * - from {banks, problem, connect, cancel, sync, signIn} = useBanks(token, onLocked, revision);
 *   while banks is null only the heading and the problem alert are shown.
 * - when banks.setup: <p className="banks-setup">{banks.setup}</p> and no buttons at all (no
 *   "Sign in again" either).
 *   Else <div className="bank-actions"> with <button type="button">Connect a bank</button> and, only
 *   when banks.banks has an item, <button type="button">Sync</button>. Both have
 *   aria-disabled={banks.status !== "idle"} (never the `disabled` attribute) and their click does
 *   nothing while not idle.
 * - when banks.linkUrl: <div className="bank-link"> with, first, only when banks.signInBankId is not
 *   null, <p>{`Sign in to ${name} on Plaid's page.`}</p> (name is that bank's in banks.banks);
 *   then <a href={banks.linkUrl} target="_blank" rel="noopener noreferrer">Continue to Plaid</a>,
 *   <p>Finish in the Plaid tab, then come back here.</p> and <button type="button">Cancel</button>
 *   (calls cancel(), and focuses the "Connect a bank" button through a ref, since this button goes).
 * - when banks.status is "syncing": <p role="status">Syncing...</p>
 * - <p role="alert" className="banks-error"> for banks.error, and one for `problem`, each only when
 *   not null.
 * - when banks.banks has an item: <ul className="rules"> with, for each,
 *   <BankRow key={bank.id} bank={bank} idle={banks.status === "idle"}
 *   onSignIn={banks.setup ? undefined : () => signIn(bank.id)} />.
 */
export function BanksSection({
  token,
  onLocked,
  revision,
}: {
  token: string;
  onLocked: () => void;
  revision?: number;
}): ReactElement {
  const { banks, problem, connect, cancel, sync, signIn } = useBanks(token, onLocked, revision);
  const connectButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <section className="banks" aria-labelledby="banks-heading">
      <h2 id="banks-heading">Banks</h2>
      {banks == null && problem != null && (
        <p role="alert" className="banks-error">{problem}</p>
      )}
      {banks != null && banks.setup != null && (
        <p className="banks-setup">{banks.setup}</p>
      )}
      {banks != null && banks.setup == null && (
        <div className="bank-actions">
          <button
            type="button"
            ref={connectButtonRef}
            aria-disabled={banks.status !== "idle"}
            onClick={() => {
              if (banks.status === "idle") connect();
            }}
          >
            Connect a bank
          </button>
          {banks.banks.length > 0 && (
            <button
              type="button"
              aria-disabled={banks.status !== "idle"}
              onClick={() => {
                if (banks.status === "idle") sync();
              }}
            >
              Sync
            </button>
          )}
        </div>
      )}
      {banks != null && banks.linkUrl != null && (
        <div className="bank-link">
          {banks.signInBankId != null && (
            <p>
              {`Sign in to ${
                banks.banks.find((b) => b.id === banks.signInBankId)!.name
              } on Plaid's page.`}
            </p>
          )}
          <a href={banks.linkUrl} target="_blank" rel="noopener noreferrer">
            Continue to Plaid
          </a>
          <p>Finish in the Plaid tab, then come back here.</p>
          <button
            type="button"
            onClick={() => {
              cancel();
              connectButtonRef.current?.focus();
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {banks != null && banks.status === "syncing" && (
        <p role="status">Syncing...</p>
      )}
      {banks != null && banks.error != null && (
        <p role="alert" className="banks-error">{banks.error}</p>
      )}
      {banks != null && problem != null && (
        <p role="alert" className="banks-error">{problem}</p>
      )}
      {banks != null && banks.banks.length > 0 && (
        <ul className="rules">
          {banks.banks.map((bank) => (
            <BankRow
              key={bank.id}
              bank={bank}
              idle={banks.status === "idle"}
              onSignIn={banks.setup ? undefined : () => signIn(bank.id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
```

## Tests
packages/web/src/banks.test.tsx (the slot count, the warning before a slot is used, and the earlier BanksSection tests)

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.
- Plain text in JSX exactly as written; where a sentence wraps across source lines, JSX must still render single spaces.
