import type { Account } from "@finapp/shared/schemas";
import type { ReactElement } from "react";
import { formatBalance } from "./format.ts";

const TYPE_NAMES: Record<Account["type"], string> = {
  checking: "Checking",
  savings: "Savings",
  credit: "Credit card",
  loan: "Loan",
};

// FACTORY:BEGIN accounts-section
/**
 * The accounts, in their given order:
 * <section aria-labelledby="accounts-heading">
 *   <h2 id="accounts-heading">Accounts</h2>
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label="Accounts">
 *       a <thead> row of <th scope="col">: Account, Institution, Type, Balance (className "amount")
 *       a <tbody> with one <tr> per account (key: id) of <td>: name, institution,
 *       TYPE_NAMES[type], formatBalance(account) (className "amount")
 * No inline styles.
 */
export function AccountsSection({ accounts }: { accounts: Account[] }): ReactElement {
  return (
    <section aria-labelledby="accounts-heading">
      <h2 id="accounts-heading">Accounts</h2>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="Accounts">
          <thead>
            <tr>
              <th scope="col">Account</th>
              <th scope="col">Institution</th>
              <th scope="col">Type</th>
              <th scope="col" className="amount">Balance</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.id}>
                <td>{account.name}</td>
                <td>{account.institution}</td>
                <td>{TYPE_NAMES[account.type]}</td>
                <td className="amount">{formatBalance(account)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
// FACTORY:END accounts-section
