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
const UNAVAILABLE =
  "The lookup didn't work. Tell the user, and that the app's terminal shows why. If you aren't sure what this merchant is, ask them.";
/** Shorter than the MCP server's own wait of 10 seconds. */
const TIMEOUT_MS = 8_000;
const MAX_REPLY_BYTES = 1024 * 1024;
const MAX_RESULTS = 5;

// FACTORY:BEGIN lookup-query
/**
 * The text to send for a cleaned merchant name, with amounts, dates and account numbers inside the
 * name taken out. A "digit" is any /\p{Nd}/u character. In order:
 * 1. merchant.normalize("NFKC"); replace every "[number]" with a space.
 * 2. Split on whitespace and drop words that contain "@". In the rest, treat "*", "#" and ":" as
 *    spaces too (split again).
 * 3. Drop a word that has a digit if any of these holds (check neighbors in the list from step 2,
 *    before anything is dropped by this step):
 *    a. it has 3 or more digits;
 *    b. two of its digits have only non-letter, non-digit characters between them
 *       (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u): 5.99, 12/25, 12_34;
 *    c. it has a currency sign (/\p{Sc}/u);
 *    d. it is a month glued to a number: DEC25, 25DEC, 1st-style endings included (25thDec);
 *    e. the word before or after it is a month name or a money marker (has a currency sign, or is
 *       USD, EUR, GBP or CAD, ignoring case).
 *    Month names, ignoring case, the whole word with an optional final ".": jan(uary), feb(ruary),
 *    mar(ch), apr(il), may, jun(e), jul(y), aug(ust), sep, sept(ember), oct(ober), nov(ember),
 *    dec(ember). So "Market" is not a month.
 * 4. If the words left hold more than 3 digits altogether, drop every word that has a digit.
 * Words without digits are kept. Join with one space. Returns "" if the result has no letter
 * (/\p{L}/u).
 */
export function lookupQuery(merchant: string): string {
  // Step 1: Normalize and replace [number] with space
  let text = merchant.normalize("NFKC").replace(/\[number\]/g, " ");

  // Step 2: Split on whitespace, drop words with "@", then split on *, #, :
  let words = text
    .split(/\s+/)
    .filter((w) => !w.includes("@"))
    .flatMap((w) => w.split(/[*#:]/))
    .filter((w) => w !== "");

  // Helpers for step 3
  const monthNames = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?$/i;
  const isMoneyMarker = (w: string): boolean =>
    /\p{Sc}/u.test(w) || /^(usd|eur|gbp|cad)$/i.test(w);

  const isMonthGlued = (w: string): boolean =>
    monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")) && /\p{Nd}/u.test(w);

  // Step 3: Drop words with digits if conditions hold
  const toDrop = new Set<number>();
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (!/\p{Nd}/u.test(w)) continue;

    // a. 3 or more digits
    if ((w.match(/\p{Nd}/gu) || []).length >= 3) {
      toDrop.add(i);
      continue;
    }

    // b. two digits with only non-letter, non-digit between them
    if (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u.test(w)) {
      toDrop.add(i);
      continue;
    }

    // c. currency sign
    if (/\p{Sc}/u.test(w)) {
      toDrop.add(i);
      continue;
    }

    // d. month glued to a number
    if (isMonthGlued(w)) {
      toDrop.add(i);
      continue;
    }

    // e. neighbor is month name or money marker
    if (i > 0 && (monthNames.test(words[i - 1]!) || isMoneyMarker(words[i - 1]!))) {
      toDrop.add(i);
      continue;
    }
    if (i < words.length - 1 && (monthNames.test(words[i + 1]!) || isMoneyMarker(words[i + 1]!))) {
      toDrop.add(i);
      continue;
    }
  }

  words = words.filter((_, i) => !toDrop.has(i));

  // Step 4: If more than 3 digits total, drop every word with a digit
  const totalDigits = words.reduce(
    (count, w) => count + (w.match(/\p{Nd}/gu) || []).length,
    0,
  );
  if (totalDigits > 3) {
    words = words.filter((w) => !/\p{Nd}/u.test(w));
  }

  // Join and check for letters
  const result = words.join(" ");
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

// FACTORY:BEGIN failure-cause
/**
 * A short, safe reason for a failed search, built only from these fixed forms. In order:
 * - an Error whose message matches /^HTTP \d{3}$/ (searchService's own): that message;
 * - an Error (or DOMException) with name "TimeoutError": "timed out";
 * - a TypeError (what fetch throws when it can't connect): "could not connect";
 * - anything else: "unexpected reply".
 */
function failureCause(error: unknown): string {
  if (error instanceof Error && /^HTTP \d{3}$/.test(error.message)) {
    return error.message;
  }
  if ((error instanceof Error || error instanceof DOMException) && error.name === "TimeoutError") {
    return "timed out";
  }
  if (error instanceof TypeError) {
    return "could not connect";
  }
  return "unexpected reply";
}
// FACTORY:END failure-cause

// FACTORY:BEGIN lookup-merchant
/**
 * Looks up one merchant for the agent. In this order:
 * - no transaction of readLabelSources(dir) has cleanMerchant(merchant) === `merchant`: throws
 *   ChangeError 400 NO_MATCH, and nothing is sent. This is what stops the agent from sending text
 *   of its own;
 * - `search` is undefined: { status: "off", message: OFF };
 * - lookupQuery(merchant) is "": { status: "ok", untrusted: { results: [] } }, nothing sent;
 * - search(lookupQuery(merchant)) rejects: writes exactly one line to process.stderr,
 *   "Merchant lookup failed (<failureCause(error)>). Check FINAPP_LOOKUP_URL and that the service
 *   allows format=json.\n" (never the merchant, the address, the reply or the error's text), and
 *   returns { status: "unavailable", message: UNAVAILABLE };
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
  } catch (error) {
    process.stderr.write(`Merchant lookup failed (${failureCause(error)}). Check FINAPP_LOOKUP_URL and that the service allows format=json.\n`);
    return { status: "unavailable", message: UNAVAILABLE };
  }
}
// FACTORY:END lookup-merchant
