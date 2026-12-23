target: packages/server/src/lookup.ts
markers: lookup-merchant

## Functions (current code)
```ts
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
  } catch {
    return { status: "unavailable", message: UNAVAILABLE };
  }
}
```

## Task
The catch must now write the one line to process.stderr described in the doc comment.

## Context
failureCause(error: unknown): string is defined just above in this file.

## Tests
packages/server/src/lookup.test.ts, describe("lookupQuery") and describe("lookupMerchant")

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions and constants inside the body are fine). Keep the signature exactly. Keep the doc comment as it is.
