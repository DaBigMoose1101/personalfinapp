// The user's inputs for the debt payoff comparison. Both changes run through the one queue
// (enqueue); expected failures throw ChangeError with nothing written.
import type { SetDebtTermsInput, SetExtraPaymentInput } from "@finapp/shared/agent-inputs";
import { parseDollarsOrZero, parsePercent } from "@finapp/shared/money";
import { ChangeError } from "./labeling.ts";
import { enqueue } from "./queue.ts";
import { ACCOUNTS_FILE, DEBT_INPUTS_FILE, readDataFile, writeDataFile } from "./storage.ts";

const NO_DEBT = "That debt no longer exists.";

// FACTORY:BEGIN set-extra-payment
/**
 * Inside enqueue: reads DEBT_INPUTS_FILE and writes it with extraCents =
 * parseDollarsOrZero(input.extraPayment)! (the input is already validated), keeping `terms`.
 * A damaged file rejects with its DataFileError and is left as it is.
 */
export function setExtraPayment(dir: string, input: SetExtraPaymentInput): Promise<void> {
  return enqueue(async () => {
    const debtInputs = await readDataFile(dir, DEBT_INPUTS_FILE);
    debtInputs.extraCents = parseDollarsOrZero(input.extraPayment)!;
    await writeDataFile(dir, DEBT_INPUTS_FILE, debtInputs);
  });
}
// FACTORY:END set-extra-payment

// FACTORY:BEGIN set-debt-terms
/**
 * Inside enqueue:
 * - ACCOUNTS_FILE has no account with id input.accountId and type "credit" or "loan" (the balance
 *   doesn't matter): throw new ChangeError(404, NO_DEBT), writing nothing;
 * - aprPercent = input.apr === null ? null : parsePercent(input.apr)!;
 *   minimumPaymentCents = input.minimumPayment === null ? null : parseDollarsOrZero(input.minimumPayment)!
 *   (0 is a value, not null);
 * - in DEBT_INPUTS_FILE's terms, both null removes this account's entry (none there is fine);
 *   else { accountId, aprPercent, minimumPaymentCents } replaces the entry in its place, or is
 *   appended. extraCents and the other entries are kept. Write the file.
 */
export function setDebtTerms(dir: string, input: SetDebtTermsInput): Promise<void> {
  return enqueue(async () => {
    const accounts = await readDataFile(dir, ACCOUNTS_FILE);
    const account = accounts.find(
      (a) => a.id === input.accountId && (a.type === "credit" || a.type === "loan")
    );
    if (!account) {
      throw new ChangeError(404, NO_DEBT);
    }

    const aprPercent = input.apr === null ? null : parsePercent(input.apr)!;
    const minimumPaymentCents = input.minimumPayment === null ? null : parseDollarsOrZero(input.minimumPayment)!;

    const debtInputs = await readDataFile(dir, DEBT_INPUTS_FILE);

    if (aprPercent === null && minimumPaymentCents === null) {
      debtInputs.terms = debtInputs.terms.filter((t) => t.accountId !== input.accountId);
    } else {
      const existingIndex = debtInputs.terms.findIndex((t) => t.accountId === input.accountId);
      const newTerm = { accountId: input.accountId, aprPercent, minimumPaymentCents };
      if (existingIndex >= 0) {
        debtInputs.terms[existingIndex] = newTerm;
      } else {
        debtInputs.terms.push(newTerm);
      }
    }

    await writeDataFile(dir, DEBT_INPUTS_FILE, debtInputs);
  });
}
// FACTORY:END set-debt-terms
