target: packages/server/src/plaid-client.ts
markers: plaid-post, is-plaid-url, create-link, link-result, create-plaid-client

## Functions

```ts
// FACTORY:BEGIN plaid-post
/**
 * The PlaidPost for one set of keys. Each call does fetch(baseUrl + path) with method "POST",
 * body JSON.stringify(body), redirect "error", the headers "Content-Type": "application/json",
 * "PLAID-CLIENT-ID": keys.clientId, "PLAID-SECRET": keys.secret, "Plaid-Version": "2020-09-14",
 * and signal AbortSignal.any([signal, AbortSignal.timeout(PLAID_TIMEOUT_MS)]).
 * Resolves with schema's parsed data for a 2xx reply that passes it. Rejects only with PlaidError:
 * - fetch or reading the body fails (network, redirect, timeout, abort, a bad header value):
 *   code "UNREACHABLE";
 * - the body is not JSON: null;
 * - a non-2xx status: the body's error_code if it is a string matching /^[A-Z_]{1,80}$/, else null;
 * - a 2xx body that fails schema: null.
 * Never puts keys, tokens, the body or a caught error (no `cause`) in the error, and logs nothing.
 */
export function plaidPost(keys: PlaidKeys, baseUrl: string): PlaidPost {
  throw new Error("not implemented");
}
// FACTORY:END plaid-post

// FACTORY:BEGIN is-plaid-url
/**
 * True only if `url` parses with new URL, its protocol is "https:" and its hostname is "plaid.com"
 * or ends with ".plaid.com". Never throws.
 */
export function isPlaidUrl(url: string): boolean {
  throw new Error("not implemented");
}
// FACTORY:END is-plaid-url

// FACTORY:BEGIN create-link
/**
 * POST "/link/token/create" (schema linkTokenReply) with exactly this body:
 * { client_name: "Personal Finance", language: "en", country_codes: ["US"],
 *   user: { client_user_id: "local-user" }, products: ["transactions"],
 *   required_if_supported_products: ["liabilities"], transactions: { days_requested: 730 },
 *   hosted_link: {} }
 * Returns { linkToken: link_token, url: hosted_link_url }. Throws new PlaidError(null) if
 * !isPlaidUrl(hosted_link_url). The client id and secret are sent as headers by `post`, not here.
 */
export async function createLink(post: PlaidPost, signal: AbortSignal): Promise<{ linkToken: string; url: string }> {
  throw new Error("not implemented");
}
// FACTORY:END create-link

// FACTORY:BEGIN link-result
/**
 * POST "/link/token/get" (schema linkGetReply) with { link_token: linkToken }. Looks through
 * link_sessions (missing or null means none) in order for the first
 * results.item_add_results[] entry: { status: "done", publicToken: public_token,
 * institutionId: institution.institution_id or null if missing or empty,
 * institution: institution.name, or "Bank" if missing, null or blank after trim }.
 * With no such entry: { status: "ended" } if any session has a non-empty finished_at, else
 * { status: "waiting" }.
 */
export async function linkResult(post: PlaidPost, linkToken: string, signal: AbortSignal): Promise<LinkResult> {
  throw new Error("not implemented");
}
// FACTORY:END link-result

// FACTORY:BEGIN create-plaid-client
/**
 * The PlaidClient over plaidPost(keys, baseUrl ?? PLAID_SANDBOX_URL). Returns an object with:
 * - createLink(signal): createLink(post, signal);
 * - linkResult(linkToken, signal): linkResult(post, linkToken, signal);
 * - exchange(publicToken, signal): POST "/item/public_token/exchange" { public_token: publicToken }
 *   (exchangeReply), returning { itemId: item_id, accessToken: access_token };
 * - accounts(accessToken, signal): POST "/accounts/get" { access_token: accessToken }
 *   (accountsReply), returning `accounts`;
 * - liabilities(accessToken, signal): POST "/liabilities/get" { access_token } (liabilitiesReply),
 *   returning `liabilities`;
 * - refresh(accessToken, signal): POST "/transactions/refresh" { access_token } (refreshReply),
 *   resolving undefined;
 * - transactionPage(accessToken, cursor, signal): POST "/transactions/sync" (syncReply) with
 *   { access_token, count: 500 } and also `cursor` only when cursor is not null; returns the reply.
 * Inside the object, the method names createLink and linkResult do not shadow the module functions
 * when written as arrow properties (createLink: (signal) => createLink(post, signal)).
 */
export function createPlaidClient(options: { keys: PlaidKeys; baseUrl?: string }): PlaidClient {
  throw new Error("not implemented");
}
// FACTORY:END create-plaid-client
```

## Context

- PlaidError, the reply schemas, LinkResult, TransactionPage, PlaidClient and PlaidPost are declared above the stubs in the target file.
- plaidPost's generic function: `return async <T>(path: string, body: object, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> => { ... }`. Do not wrap the PlaidError you throw inside a try that would catch it and change its code.

## Tests

packages/server/src/plaid-client.test.ts (fake server in packages/server/src/fake-plaid.ts)

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
