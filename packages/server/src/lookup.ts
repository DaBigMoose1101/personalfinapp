// Looking up which business a merchant name is. The one place this app sends data outside this
// computer: only a merchant name that is already in the transactions, and only when the user has
// set FINAPP_LOOKUP_URL.
import { cleanBankText } from "@finapp/shared/bank-text";
import { cleanMerchant } from "@finapp/shared/labels";
import { ChangeError } from "./labeling.ts";
import { readLabelSources } from "./overview.ts";

export type LookupResult = { title: string; snippet: string };

/** Searches for one query. Rejects when the service fails. */
export type MerchantSearch = (query: string) => Promise<LookupResult[]>;

/** What the agent gets back. Text from the search service appears only inside `untrusted`. */
export type LookupReply =
  | { status: "off" | "unavailable"; message: string }
  | { status: "ok"; untrusted: { results: LookupResult[] } };

const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
const OFF = "Lookup isn't set up. If you aren't sure what this merchant is, ask the user.";
const UNAVAILABLE = "The lookup didn't work. If you aren't sure what this merchant is, ask the user.";
/** Shorter than the MCP server's own wait of 10 seconds. */
const TIMEOUT_MS = 8_000;
const MAX_REPLY_BYTES = 1024 * 1024;
const MAX_RESULTS = 5;

// FACTORY:BEGIN lookup-query
/**
 * The text to send for a cleaned merchant name, with anything that could identify a person or an
 * account taken out. In order: remove every "[number]"; remove every whitespace-separated word
 * that contains "@"; remove every match of /\d(?:[ .-]?\d){3,}/g (4 or more digits, perhaps
 * split by single spaces, dots or hyphens); collapse whitespace runs to one space and trim.
 * Returns "" if what is left has no letter (/\p{L}/u).
 */
export function lookupQuery(merchant: string): string {
  throw new Error("not implemented");
}
// FACTORY:END lookup-query

// FACTORY:BEGIN search-service
/**
 * One request to the search service (the JSON format of SearXNG). Copies `url`, sets the query
 * parameters q=<query> and format=json (keeping the others), and calls fetch with only the header
 * "Accept: application/json", redirect: "error" and signal: AbortSignal.timeout(timeoutMs).
 * Rejects if the request fails or times out, the status is not 200, the body is over
 * MAX_REPLY_BYTES (count the bytes while reading res.body and stop there), it is not JSON, or it
 * has no array `results`. Otherwise, from `results` in order: skip items that are not objects with
 * a string `title`; title = cleanBankText(title.slice(0, 1000)); snippet the same from `content`,
 * or "" if `content` is not a string; skip items where both are ""; return at most MAX_RESULTS.
 * Nothing else from the reply is returned (no addresses).
 */
export async function searchService(url: URL, query: string, timeoutMs: number): Promise<LookupResult[]> {
  throw new Error("not implemented");
}
// FACTORY:END search-service

// FACTORY:BEGIN create-search
/**
 * A MerchantSearch that calls searchService(url, query, timeoutMs) and remembers each successful
 * result, and each request in progress, by query (a Map of promises), so one query is sent at
 * most once while the app runs. A failed request is forgotten, so it can be tried again.
 */
export function createSearch(url: URL, timeoutMs: number = TIMEOUT_MS): MerchantSearch {
  throw new Error("not implemented");
}
// FACTORY:END create-search

// FACTORY:BEGIN lookup-merchant
/**
 * Looks up one merchant for the agent. In this order:
 * - no transaction of readLabelSources(dir) has cleanMerchant(merchant) === `merchant`: throws
 *   ChangeError 400 NO_MATCH, and nothing is sent. This is what stops the agent from sending text
 *   of its own;
 * - `search` is undefined: { status: "off", message: OFF };
 * - lookupQuery(merchant) is "": { status: "ok", untrusted: { results: [] } }, nothing sent;
 * - search(lookupQuery(merchant)) rejects: { status: "unavailable", message: UNAVAILABLE }
 *   (the error is not shown or logged);
 * - else { status: "ok", untrusted: { results } }.
 * Changes nothing on disk.
 */
export async function lookupMerchant(
  dir: string,
  merchant: string,
  search: MerchantSearch | undefined,
): Promise<LookupReply> {
  throw new Error("not implemented");
}
// FACTORY:END lookup-merchant
