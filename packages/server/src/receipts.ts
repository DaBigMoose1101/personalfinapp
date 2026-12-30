// Email receipts: submitting, approving, rejecting, matching and settling. Every change runs as one
// enqueue() task and reads everything before its first write. Bank files are never written here.
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { ApproveReceiptInput, AttachReceiptInput, SubmitReceiptInput } from "@finapp/shared/agent-inputs";
import { cleanEmailLine, cleanEmailText } from "@finapp/shared/email-text";
import { parseDollars } from "@finapp/shared/money";
import { checkReceiptAmount, mentionsRefund } from "@finapp/shared/receipt-check";
import {
  candidatesFor,
  EMAIL_ACCOUNT_ID,
  MAX_OPEN_RECEIPTS,
  possibleDuplicate,
  settleLabels,
  settleReceipts,
} from "@finapp/shared/receipts";
import type { Label, Receipt, Transaction } from "@finapp/shared/schemas";
import { MAX_BODY_CHARS } from "./email-api.ts";
import type { Email } from "./email.ts";
import { ChangeError } from "./labeling.ts";
import type { MailBody } from "./mail-source.ts";
import { readBankSources } from "./overview.ts";
import { enqueue } from "./queue.ts";
import { localDate } from "./sample.ts";
import { LABELS_FILE, readDataFile, RECEIPTS_FILE, writeDataFile } from "./storage.ts";

export const KNOWN_EMAIL = "That email was already submitted. Don't submit it again.";
export const AMOUNT_MISSING = "That amount isn't in the email. Use the total charged, exactly as written.";
export const NOT_USD = "That amount isn't clearly in US dollars, so it can't be recorded.";
export const IS_REFUND = "That looks like a refund, so it can't be recorded as an expense.";
export const FUTURE_DATE = "That date is in the future. Submit it once it has been paid.";
export const BEFORE_BANK_DATA = "That date is before your bank data starts.";
export const TOO_MANY_RECEIPTS = "100 receipts are waiting. Ask the user to review them in the dashboard first.";
export const NOT_WAITING = "That receipt is no longer waiting.";
export const NOT_CANDIDATE = "That transaction no longer matches. Pick again.";

export type SubmitResult = {
  result: "attached" | "user-picks" | "suggested";
  mentionsRefund: boolean;
  possibleDuplicate: boolean;
};

/** What a change reads before it writes. `bank` holds no email expense. */
export type ReceiptState = { receipts: Receipt[]; labels: Record<string, Label>; bank: Transaction[] };

// FACTORY:BEGIN fingerprint-of
/**
 * The 64-hex sha256 of JSON.stringify([receivedAt, senderAddress, subject, body]) of the raw,
 * uncleaned message.
 */
export function fingerprintOf(message: MailBody): string {
  const payload = JSON.stringify([message.receivedAt, message.senderAddress, message.subject, message.body]);
  const hash = createHash("sha256").update(payload).digest("hex");
  return hash;
}
// FACTORY:END fingerprint-of

// FACTORY:BEGIN check-receipt-date
/**
 * Throws ChangeError(400, FUTURE_DATE) if date > today, else ChangeError(400, BEFORE_BANK_DATA) if
 * `bank` is empty or date is before its earliest transaction date. Dates are YYYY-MM-DD strings.
 */
export function checkReceiptDate(date: string, today: string, bank: Transaction[]): void {
  if (date > today) {
    throw new ChangeError(400, FUTURE_DATE);
  }
  if (bank.length === 0) {
    throw new ChangeError(400, BEFORE_BANK_DATA);
  }
  const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0]!.date);
  if (date < earliest) {
    throw new ChangeError(400, BEFORE_BANK_DATA);
  }
}
// FACTORY:END check-receipt-date

// FACTORY:BEGIN read-receipt-state
/**
 * { receipts: RECEIPTS_FILE, labels, bank: transactions }, the last two from readBankSources(dir).
 * Writes nothing. A damaged file rejects with DataFileError.
 */
export async function readReceiptState(dir: string): Promise<ReceiptState> {
  const receipts = await readDataFile<Receipt[]>(dir, RECEIPTS_FILE);
  const { labels, transactions } = await readBankSources(dir);
  return { receipts, labels, bank: transactions };
}
// FACTORY:END read-receipt-state

// FACTORY:BEGIN commit-receipts
/**
 * The settling step, and the only writer. `before` is what was read; `changed` is the receipts
 * after the caller's change. settled = settleReceipts(changed, before.bank); labels =
 * settleLabels(before.labels, settled). Write LABELS_FILE only if labels differ from
 * before.labels, THEN RECEIPTS_FILE only if settled differs from before.receipts (compare with
 * isDeepStrictEqual). Resolves to settled. Must be called inside an enqueued task.
 */
export async function commitReceipts(dir: string, before: ReceiptState, changed: Receipt[]): Promise<Receipt[]> {
  const settled = settleReceipts(changed, before.bank);
  const labels = settleLabels(before.labels, settled);

  if (!isDeepStrictEqual(labels, before.labels)) {
    await writeDataFile(dir, LABELS_FILE, labels);
  }

  if (!isDeepStrictEqual(settled, before.receipts)) {
    await writeDataFile(dir, RECEIPTS_FILE, settled);
  }

  return settled;
}
// FACTORY:END commit-receipts

// FACTORY:BEGIN settle
/**
 * The settling step alone: readReceiptState, then commitReceipts with the receipts unchanged.
 * NOT enqueued: callers already run inside an enqueued task (calling enqueue here would deadlock).
 */
export async function settle(dir: string): Promise<void> {
  const receipts = await readDataFile(dir, RECEIPTS_FILE);
  const { labels, transactions: bank } = await readBankSources(dir);
  const before: ReceiptState = { receipts, labels, bank };
  await commitReceipts(dir, before, receipts);
}
// FACTORY:END settle

// FACTORY:BEGIN submit-receipt
/**
 * Records a receipt the agent found. A refused submission stores nothing.
 * 1. Read RECEIPTS_FILE; if one has this inboxId AND messageId: ChangeError(400, KNOWN_EMAIL),
 *    without reading the email.
 * 2. message = await email.read({ inboxId, messageId }) (its EmailError passes through).
 * 3. cents = parseDollars(input.amount); subject = cleanEmailLine(message.subject); body =
 *    cleanEmailText(message.body, MAX_BODY_CHARS).text. checkReceiptAmount(subject, body, cents):
 *    "missing" AMOUNT_MISSING, "not-usd" NOT_USD, "refund" IS_REFUND, each ChangeError 400.
 * 4. In one enqueue() task: state = readReceiptState(dir). A receipt with this inboxId and
 *    messageId, or with fingerprintOf(message) as fingerprint (any status): KNOWN_EMAIL.
 *    checkReceiptDate(input.date, today, state.bank). MAX_OPEN_RECEIPTS or more receipts already
 *    "open": TOO_MANY_RECEIPTS (400). Append { id: randomUUID(), inboxId, messageId, fingerprint,
 *    subject, receivedAt: message.receivedAt, merchant, amountCents: cents, date, mentionsRefund:
 *    mentionsRefund(subject + "\n" + body), status: "open", transactionId: null, declinedIds: [] }
 *    and commitReceipts(dir, state, [...state.receipts, receipt]).
 * Resolves, from the settled receipt, to exactly { result, mentionsRefund, possibleDuplicate:
 * possibleDuplicate(receipt, settled) }. result: "attached" if attached; else "user-picks" if
 * candidatesFor(receipt, state.bank, attached transactionIds) is not empty; else "suggested".
 */
export async function submitReceipt(
  dir: string,
  email: Email,
  input: SubmitReceiptInput,
  today: string = localDate(new Date()),
): Promise<SubmitResult> {
  // 1. Read RECEIPTS_FILE; if one has this inboxId AND messageId: ChangeError(400, KNOWN_EMAIL)
  const receipts = await readDataFile<Receipt[]>(dir, RECEIPTS_FILE);
  if (receipts.some((r) => r.inboxId === input.inboxId && r.messageId === input.messageId)) {
    throw new ChangeError(400, KNOWN_EMAIL);
  }

  // 2. Read the email (EmailError passes through)
  const message = await email.read({ inboxId: input.inboxId, messageId: input.messageId });

  // 3. Parse amount, clean subject and body, check receipt amount
  const cents = parseDollars(input.amount)!;
  const subject = cleanEmailLine(message.subject);
  const body = cleanEmailText(message.body, MAX_BODY_CHARS).text;
  const amountCheck = checkReceiptAmount(subject, body, cents);
  if (amountCheck === "missing") throw new ChangeError(400, AMOUNT_MISSING);
  if (amountCheck === "not-usd") throw new ChangeError(400, NOT_USD);
  if (amountCheck === "refund") throw new ChangeError(400, IS_REFUND);

  // 4. In one enqueue() task: validate, create, and commit
  const { receipt, settled, bank } = await enqueue(async () => {
    const state = await readReceiptState(dir);

    // Check for duplicate by inboxId+messageId or fingerprint (any status)
    const fingerprint = fingerprintOf(message);
    if (
      state.receipts.some(
        (r) =>
          (r.inboxId === input.inboxId && r.messageId === input.messageId) ||
          r.fingerprint === fingerprint
      )
    ) {
      throw new ChangeError(400, KNOWN_EMAIL);
    }

    // Validate date
    checkReceiptDate(input.date, today, state.bank);

    // Check MAX_OPEN_RECEIPTS
    const openCount = state.receipts.filter((r) => r.status === "open").length;
    if (openCount >= MAX_OPEN_RECEIPTS) {
      throw new ChangeError(400, TOO_MANY_RECEIPTS);
    }

    // Build the new receipt
    const newReceipt: Receipt = {
      id: randomUUID(),
      inboxId: input.inboxId,
      messageId: input.messageId,
      fingerprint,
      subject,
      receivedAt: message.receivedAt,
      merchant: input.merchant,
      amountCents: cents,
      date: input.date,
      mentionsRefund: mentionsRefund(subject + "\n" + body),
      status: "open",
      transactionId: null,
      declinedIds: [],
    };

    // Commit and get settled receipts
    const settled = await commitReceipts(dir, state, [...state.receipts, newReceipt]);
    return { receipt: newReceipt, settled, bank: state.bank };
  });

  // 5. Resolve to SubmitResult
  const attachedTransactionIds = new Set<string>(
    settled.filter((r) => r.status === "attached" && r.transactionId).map((r) => r.transactionId!)
  );

  const isAttached = settled.some((r) => r.id === receipt.id && r.status === "attached");

  let result: "attached" | "user-picks" | "suggested";
  if (isAttached) {
    result = "attached";
  } else {
    const candidates = candidatesFor(receipt, bank, attachedTransactionIds);
    result = candidates.length > 0 ? "user-picks" : "suggested";
  }

  return {
    result,
    mentionsRefund: receipt.mentionsRefund,
    possibleDuplicate: possibleDuplicate(receipt, settled),
  };
}
// FACTORY:END submit-receipt

// FACTORY:BEGIN approve-receipt
/**
 * The user approves a waiting receipt, perhaps corrected. Enqueued. The receipt with input.id must
 * be "open", else ChangeError(404, NOT_WAITING). checkReceiptDate(input.date, today, bank). It
 * takes merchant, amountCents (parseDollars(input.amount)) and date from input and becomes
 * "approved"; commitReceipts may then attach it. The amount need not be in the email.
 */
export function approveReceipt(dir: string, input: ApproveReceiptInput, today: string = localDate(new Date())): Promise<void> {
  return enqueue(async () => {
    const state = await readReceiptState(dir);
    const receipt = state.receipts.find((r) => r.id === input.id);
    if (!receipt || receipt.status !== "open") {
      throw new ChangeError(404, NOT_WAITING);
    }
    checkReceiptDate(input.date, today, state.bank);
    const amountCents = parseDollars(input.amount)!;
    const next: Receipt = {
      ...receipt,
      merchant: input.merchant,
      amountCents,
      date: input.date,
      status: "approved",
    };
    const receipts = state.receipts.map((r) => (r === receipt ? next : r));
    await commitReceipts(dir, state, receipts);
  });
}
// FACTORY:END approve-receipt

// FACTORY:BEGIN reject-receipt
/**
 * Enqueued. An "open" or "approved" receipt becomes "rejected", for good; then commitReceipts.
 * Unknown id or another status: ChangeError(404, NOT_WAITING).
 */
export function rejectReceipt(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const state = await readReceiptState(dir);
    const receipt = state.receipts.find((r) => r.id === id);
    if (!receipt || (receipt.status !== "open" && receipt.status !== "approved")) {
      throw new ChangeError(404, NOT_WAITING);
    }
    const next: Receipt = { ...receipt, status: "rejected" };
    const receipts = state.receipts.map((r) => (r === receipt ? next : r));
    await commitReceipts(dir, state, receipts);
  });
}
// FACTORY:END reject-receipt

// FACTORY:BEGIN attach-receipt
/**
 * The user picks the transaction. Enqueued. The receipt must be "open" (else ChangeError(404,
 * NOT_WAITING)) and input.transactionId one of candidatesFor(receipt, bank, attached
 * transactionIds) (else ChangeError(404, NOT_CANDIDATE)). It becomes "attached" with that
 * transactionId; then commitReceipts.
 */
export function attachReceipt(dir: string, input: AttachReceiptInput): Promise<void> {
  return enqueue(async () => {
    const state = await readReceiptState(dir);
    const receipts = state.receipts.map(r => ({ ...r }));

    const receipt = receipts.find(r => r.id === input.id);
    if (!receipt || receipt.status !== "open") {
      throw new ChangeError(404, NOT_WAITING);
    }

    const bank = await readBankSources(dir);
    const attachedTransactionIds = new Set<string>(
      receipts
        .filter(r => r.status === "attached" && r.transactionId)
        .map(r => r.transactionId!)
    );

    const candidates = candidatesFor(receipt, bank.transactions, attachedTransactionIds);
    const isCandidate = candidates.some(c => c.id === input.transactionId);

    if (!isCandidate) {
      throw new ChangeError(404, NOT_CANDIDATE);
    }

    const idx = receipts.findIndex(r => r.id === input.id);
    receipts[idx] = { ...receipt, status: "attached", transactionId: input.transactionId };

    await commitReceipts(dir, state, receipts);
  });
}
// FACTORY:END attach-receipt

// FACTORY:BEGIN unmatch-receipt
/**
 * "Not this receipt" and "None of these". Enqueued.
 * - "attached": add its transactionId to declinedIds, make it "open" with transactionId null;
 * - "open": add the id of every current candidate (candidatesFor with the attached
 *   transactionIds as taken) to declinedIds;
 * - unknown id or another status: ChangeError(404, NOT_WAITING).
 * declinedIds gets no duplicates. Then commitReceipts, which may match it elsewhere.
 */
export function unmatchReceipt(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const state = await readReceiptState(dir);
    const receipts = state.receipts.map(r => ({ ...r }));

    const receipt = receipts.find(r => r.id === id);
    if (!receipt || (receipt.status !== "attached" && receipt.status !== "open")) {
      throw new ChangeError(404, NOT_WAITING);
    }

    const bank = await readBankSources(dir);
    const attachedTransactionIds = new Set<string>(
      receipts
        .filter(r => r.status === "attached" && r.transactionId)
        .map(r => r.transactionId!)
    );

    if (receipt.status === "attached") {
      if (receipt.transactionId && !receipt.declinedIds.includes(receipt.transactionId)) {
        receipt.declinedIds = [...receipt.declinedIds, receipt.transactionId];
      }
      receipt.status = "open";
      receipt.transactionId = null;
    } else {
      const candidates = candidatesFor(receipt, bank.transactions, attachedTransactionIds);
      for (const candidate of candidates) {
        if (!receipt.declinedIds.includes(candidate.id)) {
          receipt.declinedIds = [...receipt.declinedIds, candidate.id];
        }
      }
    }

    await commitReceipts(dir, state, receipts);
  });
}
// FACTORY:END unmatch-receipt
