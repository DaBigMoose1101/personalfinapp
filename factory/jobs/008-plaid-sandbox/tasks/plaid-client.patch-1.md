target: packages/server/src/plaid-client.ts
markers: link-result, create-plaid-client

## Current code

```ts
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
  const result = await post("/link/token/get", { link_token: linkToken }, linkGetReply, signal);
  const sessions = result.link_sessions;
  if (!sessions || sessions.length === 0) {
    return { status: "waiting" };
  }

  for (const session of sessions) {
    const itemAddResults = session.results?.item_add_results;
    if (itemAddResults && itemAddResults.length > 0) {
      for (const item of itemAddResults) {
        if (item.status === "done") {
          const institution = item.institution;
          const institutionId =
            institution && typeof institution.institution_id === "string" && institution.institution_id.length > 0
              ? institution.institution_id
              : null;
          const institutionName =
            institution && typeof institution.name === "string" && institution.name.trim().length > 0
              ? institution.name
              : "Bank";
          return {
            status: "done",
            publicToken: item.public_token,
            institutionId,
            institution: institutionName,
          };
        }
      }
    }
  }

  // No "done" item found; check if any session finished
  const hasFinished = sessions.some((s) => s.finished_at !== null && typeof s.finished_at === "string" && s.finished_at.length > 0);
  if (hasFinished) {
    return { status: "ended" };
  }
  return { status: "waiting" };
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
  const post = plaidPost(options.keys, options.baseUrl ?? PLAID_SANDBOX_URL);

  return {
    createLink: (signal: AbortSignal) => createLink(post, signal),
    linkResult: (linkToken: string, signal: AbortSignal) => linkResult(post, linkToken, signal),
    exchange: (publicToken: string, signal: AbortSignal) =>
      post("/item/public_token/exchange", { public_token: publicToken }, exchangeReply, signal).then((r) => ({
        itemId: r.item_id,
        accessToken: r.access_token,
      })),
    accounts: (accessToken: string, signal: AbortSignal) =>
      post("/accounts/get", { access_token: accessToken }, accountsReply, signal).then((r) => r.accounts),
    liabilities: (accessToken: string, signal: AbortSignal) =>
      post("/liabilities/get", { access_token: accessToken }, liabilitiesReply, signal).then((r) => r.liabilities),
    refresh: (accessToken: string, signal: AbortSignal) =>
      post("/transactions/refresh", { access_token: accessToken }, refreshReply, signal),
    transactionPage: (accessToken: string, cursor: string | null, signal: AbortSignal) =>
      post(
        "/transactions/sync",
        cursor !== null ? { access_token: accessToken, count: 500, cursor } : { access_token: accessToken, count: 500 },
        syncReply,
        signal,
      ),
  };
}
// FACTORY:END create-plaid-client
```

## Diagnosis and fixes (with the output seen)

`error TS2339: Property 'status' does not exist` in linkResult; tests expect status "done" but got "ended"/"waiting". `error TS2322: Promise<Record<string, never>> is not assignable to Promise<void>`; test "refreshes": expected {} to be undefined.
1. linkResult: item_add_results entries have no `status` field. Take the FIRST entry of the first session that has any entry; remove the `item.status === "done"` check.
2. createPlaidClient refresh: add `.then(() => undefined)`.

## Context

Entry shape: { public_token: string; institution?: { name?: string | null; institution_id?: string | null } | null }.

## Tests

packages/server/src/plaid-client.test.ts Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess: `array[i]` and `record[key]` are possibly undefined, so use `!` after you have checked.
