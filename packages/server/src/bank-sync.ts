// Copies one bank's data from Plaid into the data set.
import { mapAccount, mapLiabilities, mapTransaction, moveCategory, type PlaidTransaction } from "@finapp/shared/plaid-map";
import type { Account, Category, Label, Liability, Transaction } from "@finapp/shared/schemas";
import { z } from "zod";
import { PlaidError, type PlaidClient } from "./plaid-client.ts";
import type { PlaidItem } from "./plaid-files.ts";
import { enqueue } from "./queue.ts";
import {
  ACCOUNTS_FILE,
  LABELS_FILE,
  LIABILITIES_FILE,
  listTransactionMonths,
  readDataFile,
  readTransactions,
  writeDataFile,
  writeTransactions,
  type DataFile,
} from "./storage.ts";

/** How far one bank has been synced. */
export type SyncState = {
  itemId: string;
  cursor: string | null;
  syncedAt: string | null;
  accountIds: string[];
  skippedAccounts: number;
};

const syncStateSchema = z.strictObject({
  itemId: z.string().min(1),
  cursor: z.string().min(1).nullable(),
  syncedAt: z.iso.datetime().nullable(),
  accountIds: z.array(z.string().min(1)),
  skippedAccounts: z.int().min(0),
});

export const SYNC_STATE_FILE: DataFile<SyncState[]> = {
  name: "sync-state.json",
  schema: z.array(syncStateSchema).refine((items) => new Set(items.map((item) => item.itemId)).size === items.length),
  empty: () => [],
};

/** The most times one fetch starts reading transaction pages. */
export const MAX_PAGINATION_ATTEMPTS = 3;

/** What one sync changes, already in the app's shapes. */
export type BankUpdate = {
  accounts: Account[];
  skippedAccounts: number;
  /** Added or changed transactions, one per id. */
  upserts: Transaction[];
  /** Ids of transactions that are gone. No id is also in `upserts`. */
  removed: string[];
  /** Upsert id to the category of a move between accounts. */
  moves: Record<string, Category>;
  liabilities: Liability[];
  cursor: string | null;
  historyComplete: boolean;
};

/** All the transaction pages of one sync, combined. */
export type TransactionChanges = {
  upserts: PlaidTransaction[];
  removed: string[];
  cursor: string | null;
  historyComplete: boolean;
};

// FACTORY:BEGIN fetch-transactions
/**
 * Reads client.transactionPage(accessToken, cursor, signal) again and again, each time with the
 * previous next_cursor, until has_more is false. Pages are combined in order with a Map, so each
 * transaction id ends as exactly one upsert (added or modified; the latest wins) or one removal
 * (a later removal cancels an upsert, and a later upsert cancels a removal; within one page apply
 * added, then modified, then removed). `cursor` of the result is the last next_cursor, or null if
 * it is "". historyComplete: the last page's transactions_update_status is
 * "HISTORICAL_UPDATE_COMPLETE".
 * If a page rejects with a PlaidError whose code is "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION",
 * drop everything collected and start again from the original `cursor`; after
 * MAX_PAGINATION_ATTEMPTS attempts reject with that error. Other errors are not caught.
 */
export async function fetchTransactions(client: PlaidClient, accessToken: string, cursor: string | null, signal: AbortSignal): Promise<TransactionChanges> {
  throw new Error("not implemented");
}
// FACTORY:END fetch-transactions

// FACTORY:BEGIN fetch-liabilities
/**
 * mapLiabilities(await client.liabilities(accessToken, signal)). A PlaidError with code
 * "NO_LIABILITY_ACCOUNTS", "PRODUCTS_NOT_SUPPORTED" or "ADDITIONAL_CONSENT_REQUIRED" gives [].
 * Every other error is not caught.
 */
export async function fetchLiabilities(client: PlaidClient, accessToken: string, signal: AbortSignal): Promise<Liability[]> {
  throw new Error("not implemented");
}
// FACTORY:END fetch-liabilities

// FACTORY:BEGIN fetch-bank
/**
 * Fetches one bank, one request at a time: client.accounts(item.accessToken, signal), then
 * fetchTransactions(client, item.accessToken, cursor, signal), then fetchLiabilities. Writes
 * nothing; any error rejects.
 * accounts: mapAccount(account, item.institution) for each, without the nulls; skippedAccounts: how
 * many were null. upserts: mapTransaction of each upsert, without the nulls. removed, cursor and
 * historyComplete as fetched. moves: for each upsert that mapped, moveCategory(
 * personal_finance_category?.detailed ?? null), when not null, keyed by the transaction id (build
 * with Object.fromEntries). liabilities as fetched.
 */
export async function fetchBank(client: PlaidClient, item: PlaidItem, cursor: string | null, signal: AbortSignal): Promise<BankUpdate> {
  throw new Error("not implemented");
}
// FACTORY:END fetch-bank

// FACTORY:BEGIN next-labels
/**
 * The labels after a sync. Returns a new record (built from entries, looked up with
 * Object.hasOwn only); never removes a label and never changes its inputs.
 * For each of `upserts`, in order:
 * 1. if pendingTransactionId is not null and has a label, copy that label to the new id when the new
 *    id has no label, or when the new id's label has setBy "agent" and the pending one has setBy
 *    "user". A user's label is never replaced.
 * 2. if the id still has no label and Object.hasOwn(moves, id), set
 *    { category: moves[id], setBy: "agent" }.
 */
export function nextLabels(labels: Record<string, Label>, upserts: Transaction[], moves: Record<string, Category>): Record<string, Label> {
  throw new Error("not implemented");
}
// FACTORY:END next-labels

// FACTORY:BEGIN changed-months
/**
 * Applies removals and upserts by id across all months. `months` maps "YYYY-MM" to that month's
 * stored transactions. An upsert goes to the month of its date (date.slice(0, 7)) and leaves every
 * other month, so no id is in two months; a removed id leaves every month. Returns a Map holding
 * only the months whose content differs (a month that lost its last transaction maps to []; a new
 * month is included). Compare contents regardless of order (by id and every field of
 * Transaction), so applying the same changes again returns an empty Map. Does not change its inputs.
 */
export function changedMonths(months: Map<string, Transaction[]>, upserts: Transaction[], removed: string[]): Map<string, Transaction[]> {
  throw new Error("not implemented");
}
// FACTORY:END changed-months

// FACTORY:BEGIN replace-owned
/**
 * `existing` with one bank's entries replaced: drops every item whose key is in `owned` and puts all
 * of `next` where the first dropped item was (at the end if none was dropped). Other items keep
 * their order. Also drops an existing item whose key equals the key of one in `next`. So doing it
 * again with the same arguments gives the same array. Does not change its inputs.
 */
export function replaceOwned<T>(existing: T[], next: T[], owned: Set<string>, key: (item: T) => string): T[] {
  throw new Error("not implemented");
}
// FACTORY:END replace-owned

// FACTORY:BEGIN apply-bank-update
/**
 * Writes one sync into the data set directory `dir`, as ONE enqueue() task. First read and compute
 * everything (accounts, liabilities, labels, sync state, every transaction month); any read error
 * rejects before the first write. `stored` is the sync state entry with this itemId (accountIds []
 * if none). `owned` = union of stored.accountIds and the ids of update.accounts. Only upserts whose
 * accountId is in `owned` are used (the rest are ignored, for labels too).
 * Then write, in exactly this order, so that repeating an interrupted sync repairs it:
 * 1. LABELS_FILE: nextLabels(...), only if it differs from what was read;
 * 2. each month of changedMonths(...), oldest first, with writeTransactions;
 * 3. ACCOUNTS_FILE: replaceOwned(accounts, update.accounts, owned, a => a.id), then
 *    LIABILITIES_FILE: replaceOwned(liabilities, update.liabilities filtered to the ids of
 *    update.accounts, owned, l => l.accountId) (always write these two with writeDataFile);
 * 4. SYNC_STATE_FILE, last: this bank's entry replaced in place (or appended) by
 *    { itemId, cursor: update.cursor, syncedAt: now.toISOString(), accountIds: [...owned],
 *      skippedAccounts: update.skippedAccounts }, keeping the stored accountIds first, in order.
 * Transactions of an account Plaid no longer returns are kept.
 */
export function applyBankUpdate(dir: string, itemId: string, update: BankUpdate, now: Date): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END apply-bank-update
