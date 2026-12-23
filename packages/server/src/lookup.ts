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
  let result = merchant;
  // Remove every "[number]"
  result = result.replace(/\[number\]/g, "");
  // Remove every whitespace-separated word that contains "@"
  result = result.replace(/\S*@\S*/g, "");
  // Remove every match of /\d(?:[ .-]?\d){3,}/g
  result = result.replace(/\d(?:[ .-]?\d){3,}/g, "");
  // Collapse whitespace runs to one space and trim
  result = result.replace(/\s+/g, " ").trim();
  // Return "" if no letter remains
  if (!/\p{L}/u.test(result)) {
    return "";
  }
  return result;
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
  // Copy URL and set query parameters
  const searchUrl = new URL(url);
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("format", "json");

  const response = await fetch(searchUrl.href, {
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (response.status !== 200) {
    throw new Error(`HTTP ${response.status}`);
  }

  // Read body and check size
  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.length;
    if (totalBytes > MAX_REPLY_BYTES) {
      reader.cancel();
      throw new Error("Reply exceeds MAX_REPLY_BYTES");
    }
    chunks.push(value);
  }

  // Concatenate chunks
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }

  // Parse JSON
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(combined));
  } catch {
    throw new Error("Response is not valid JSON");
  }

  // Check for results array
  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as { results: unknown[] }).results)) {
    throw new Error("Response has no results array");
  }

  const results = (parsed as { results: unknown[] }).results;
  const output: LookupResult[] = [];

  for (const item of results) {
    if (output.length >= MAX_RESULTS) break;

    // Skip if not a non-null object
    if (!item || typeof item !== "object") {
      continue;
    }

    // Cast item once and extract title and content
    const { title: rawTitle, content } = item as { title?: unknown; content?: unknown };

    // Skip if title is not a string
    if (typeof rawTitle !== "string") {
      continue;
    }

    const title = cleanBankText(rawTitle.slice(0, 1000));
    const snippet = typeof content === "string" ? cleanBankText(content.slice(0, 1000)) : "";

    // Skip items where both are empty
    if (title === "" && snippet === "") continue;

    output.push({ title, snippet });
  }

  return output;
}
// FACTORY:END search-service

// FACTORY:BEGIN create-search
/**
 * A MerchantSearch that calls searchService(url, query, timeoutMs) and remembers each successful
 * result, and each request in progress, by query (a Map of promises), so one query is sent at
 * most once while the app runs. A failed request is forgotten, so it can be tried again.
 */
export function createSearch(url: URL, timeoutMs: number = TIMEOUT_MS): MerchantSearch {
  const cache = new Map<string, Promise<LookupResult[]>>();

  const search: MerchantSearch = async (query: string): Promise<LookupResult[]> => {
    // If already cached (in progress or completed), return the promise
    const existing = cache.get(query);
    if (existing) {
      return existing;
    }

    // Create the promise and set it in the map before awaiting
    const promise = searchService(url, query, timeoutMs).then((results) => {
      // On success, keep the result in the cache
      return results;
    });

    cache.set(query, promise);

    // If it rejects, remove it so it can be tried again
    promise.catch(() => {
      cache.delete(query);
    });

    return promise;
  };

  return search;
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
  // Check if the merchant exists in transactions
  const sources = await readLabelSources(dir);
  const exists = sources.transactions.some((tx) => cleanMerchant(tx.merchant) === merchant);

  if (!exists) {
    throw new ChangeError(400, NO_MATCH);
  }

  // If search is undefined, lookup is off
  if (search === undefined) {
    return { status: "off", message: OFF };
  }

  // Clean the query
  const query = lookupQuery(merchant);

  // If no query left, return empty results
  if (query === "") {
    return { status: "ok", untrusted: { results: [] } };
  }

  // Try the search, catch any rejection
  try {
    const results = await search(query);
    return { status: "ok", untrusted: { results } };
  } catch {
    return { status: "unavailable", message: UNAVAILABLE };
  }
}
// FACTORY:END lookup-merchant
