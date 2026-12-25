// The "Banks" section: connecting a Plaid sandbox bank and syncing.
import type { ConnectedBank } from "@finapp/shared/banks";
import { useRef, type ReactElement } from "react";
import { useBanks } from "./banks.ts";
import { formatDateTime } from "./format.ts";

// FACTORY:BEGIN bank-row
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
// FACTORY:END bank-row

// FACTORY:BEGIN banks-section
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
// FACTORY:END banks-section
