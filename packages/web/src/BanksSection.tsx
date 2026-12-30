// The "Banks" section: connecting a bank through Plaid and syncing.
import type { ConnectedBank, SlotUse } from "@finapp/shared/banks";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useBanks } from "./banks.ts";
import { formatDateTime } from "./format.ts";

/**
 * One bank, as <li> holding, in order:
 * - <p className="merchant">{bank.name}</p>
 * - <p className="note">Last synced {formatDateTime(bank.syncedAt)}</p>, or the text
 *   "Not synced yet" when syncedAt is null (one text node: use a template string);
 * - when bank.needsSignIn: <p role="alert" className="banks-error">Needs a new sign-in. Its data
 *   won't update until you sign in again.</p> (one line of text, single spaces), and then, only if
 *   onSignIn is given, <button type="button" aria-label={`Sign in again to ${bank.name}`}
 *   aria-disabled={!idle}>Sign in again</button>, whose click calls onSignIn() only when idle.
 *   Never the `disabled` attribute.
 * - when bank.error: <p role="alert" className="banks-error">{bank.error}</p>
 * - when skippedAccounts > 0: <p className="note"> with exactly
 *   "1 account of a kind the app doesn't support" or "<n> accounts of a kind the app doesn't support"
 *   (one template string).
 * The name and errors are only ever React children or attribute values, never HTML.
 */
export function BankRow({
  bank,
  idle = true,
  onSignIn,
}: {
  bank: ConnectedBank;
  idle?: boolean;
  onSignIn?: () => void;
}): ReactElement {
  return (
    <li>
      <p className="merchant">{bank.name}</p>
      <p className="note">
        {bank.syncedAt == null
          ? "Not synced yet"
          : `Last synced ${formatDateTime(bank.syncedAt)}`}
      </p>
      {bank.needsSignIn && (
        <>
          <p role="alert" className="banks-error">
            Needs a new sign-in. Its data won't update until you sign in again.
          </p>
          {onSignIn != null && (
            <button
              type="button"
              aria-label={`Sign in again to ${bank.name}`}
              aria-disabled={!idle}
              onClick={() => {
                if (idle) onSignIn();
              }}
            >
              Sign in again
            </button>
          )}
        </>
      )}
      {bank.error != null && (
        <p role="alert" className="banks-error">{bank.error}</p>
      )}
      {bank.skippedAccounts > 0 && (
        <p className="note">
          {bank.skippedAccounts === 1
            ? "1 account of a kind the app doesn't support"
            : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}
        </p>
      )}
    </li>
  );
}

// FACTORY:BEGIN slot-count
/**
 * How many of Plaid's permanent slots are used. A fragment of:
 * - <p className="note"> with exactly "<used> of <limit> connection slots used." as ONE text node
 *   (a template string), for example "0 of 10 connection slots used.";
 * - only when used >= limit: <p className="note">Plaid will refuse another bank unless you have
 *   upgraded your plan.</p> (one line of text, single spaces).
 */
export function SlotCount({ slots }: { slots: SlotUse }): ReactElement {
  return (
    <>
      <p className="note">
        {`${slots.used} of ${slots.limit} connection slots used.`}
      </p>
      {slots.used >= slots.limit && (
        <p className="note">Plaid will refuse another bank unless you have upgraded your plan.</p>
      )}
    </>
  );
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
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="bank-confirm" role="group" aria-labelledby="bank-confirm-heading">
      <h3 id="bank-confirm-heading" tabIndex={-1} ref={headingRef}>
        Before you connect
      </h3>
      <p>Connecting a bank uses one slot for good. Removing the bank later doesn't give it back.</p>
      <p>Don't pick a bank that is already connected: it would use a slot and be refused.</p>
      <p>
        The app asks for up to 730 days of history. This can't be changed later, and older
        transactions can take a while to arrive.
      </p>
      <div className="bank-actions">
        <button type="button" onClick={onContinue}>
          Use a slot and continue
        </button>
        <button type="button" onClick={onCancel}>
          Not now
        </button>
      </div>
    </div>
  );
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
  return (
    <div className="bank-link">
      {signInName != null && (
        <p>{`Sign in to ${signInName} on Plaid's page.`}</p>
      )}
      <a href={url} target="_blank" rel="noopener noreferrer">
        Continue to Plaid
      </a>
      <p>Finish in the Plaid tab, then come back here.</p>
      {warnStay && (
        <p>
          After you sign in at Plaid, don't press Cancel or stop the app until the
          bank appears here.
        </p>
      )}
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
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
  const { banks, problem, connect, cancel, sync, signIn } = useBanks(token, onLocked, revision);
  const connectButtonRef = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);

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
        <>
          {banks.slots != null && <SlotCount slots={banks.slots} />}
          <div className="bank-actions">
            <button
              type="button"
              ref={connectButtonRef}
              aria-disabled={banks.status !== "idle"}
              onClick={() => {
                if (banks.status === "idle") {
                  if (banks.slots == null) {
                    connect();
                  } else {
                    setConfirming(true);
                  }
                }
              }}
            >
              Connect a bank
            </button>
            {banks.banks.length > 0 && (
              <button
                type="button"
                aria-disabled={banks.status !== "idle"}
                onClick={() => {
                  if (banks.status === "idle") {
                    setConfirming(false);
                    sync();
                  }
                }}
              >
                Sync
              </button>
            )}
          </div>
        </>
      )}
      {banks != null && confirming && banks.setup == null && banks.slots != null && banks.status === "idle" && (
        <ConnectConfirm
          onContinue={() => {
            setConfirming(false);
            connect();
            connectButtonRef.current?.focus();
          }}
          onCancel={() => {
            setConfirming(false);
            connectButtonRef.current?.focus();
          }}
        />
      )}
      {banks != null && banks.linkUrl != null && (
        <BankLink
          url={banks.linkUrl}
          signInName={
            banks.signInBankId != null
              ? banks.banks.find((b) => b.id === banks.signInBankId)?.name ?? null
              : null
          }
          warnStay={banks.slots != null && banks.signInBankId == null}
          onCancel={() => {
            cancel();
            connectButtonRef.current?.focus();
          }}
        />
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
// FACTORY:END banks-section
