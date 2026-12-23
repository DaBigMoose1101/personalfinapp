target: packages/server/src/lookup.ts
markers: lookup-query, search-service, create-search, lookup-merchant

## Functions
```ts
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
/**
 * A MerchantSearch that calls searchService(url, query, timeoutMs) and remembers each successful
 * result, and each request in progress, by query (a Map of promises), so one query is sent at
 * most once while the app runs. A failed request is forgotten, so it can be tried again.
 */
export function createSearch(url: URL, timeoutMs: number = TIMEOUT_MS): MerchantSearch {
  throw new Error("not implemented");
}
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
```

## Context
The constants and types are in this file. cleanBankText: packages/shared/src/bank-text.ts. cleanMerchant: packages/shared/src/labels.ts. readLabelSources(dir).transactions: packages/server/src/overview.ts. ChangeError(status, message): packages/server/src/labeling.ts.

## Tests
packages/server/src/lookup.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.
In searchService do not wrap errors: let fetch's own errors (TimeoutError, TypeError) pass through. In createSearch use a Map, set the promise before awaiting it, and delete it if it rejects.
