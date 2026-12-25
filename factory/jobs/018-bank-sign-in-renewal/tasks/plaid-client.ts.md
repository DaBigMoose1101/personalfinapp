target: packages/server/src/plaid-client.ts
markers: create-sign-in-link, needs-sign-in

## Functions
```ts
// FACTORY:BEGIN create-sign-in-link
/**
 * POST "/link/token/create" (schema linkTokenReply) in Plaid's update mode, to sign in to a bank
 * again. The body is exactly:
 * { client_name: "Personal Finance", language: "en", country_codes: ["US"],
 *   user: { client_user_id: "local-user" }, access_token: accessToken, hosted_link: {} }
 * No products, required_if_supported_products or transactions.
 * Returns { linkToken: link_token, url: hosted_link_url }. Throws new PlaidError(null) if
 * !isPlaidUrl(hosted_link_url). Errors from `post` (PlaidError) pass through.
 */
export async function createSignInLink(
  post: PlaidPost,
  accessToken: string,
  signal: AbortSignal,
): Promise<{ linkToken: string; url: string }> {
  throw new Error("not implemented");
}
// FACTORY:END create-sign-in-link

// FACTORY:BEGIN needs-sign-in
/**
 * POST "/item/get" (schema itemReply) with exactly { access_token: accessToken }. Resolves true if
 * item.error?.error_code is "ITEM_LOGIN_REQUIRED", and also if the call itself rejects with a
 * PlaidError of that code. A null or missing item.error, or any other error_code, is false.
 * Every other failure rejects as it came (a PlaidError).
 */
export async function needsSignIn(post: PlaidPost, accessToken: string, signal: AbortSignal): Promise<boolean> {
  throw new Error("not implemented");
}
// FACTORY:END needs-sign-in
```

## Context
In the same file: `PlaidPost`, `PlaidError`, `linkTokenReply`, `itemReply`, `isPlaidUrl`, and `createLink` (the closest example to follow).

## Tests
packages/server/src/plaid-client.test.ts, describe "createSignInLink" and "needsSignIn".

## Constraints
- Implement only the marked functions. Add no new functions, imports or exports beyond what the file has.
- Follow each doc comment exactly; message strings are the file's constants.

