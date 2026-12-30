target: packages/server/src/plaid-client.ts
markers: remove-item

## Functions
```ts
// FACTORY:BEGIN remove-item
/**
 * Removes the Item at Plaid, which ends the access token. POST "/item/remove" (schema
 * removeItemReply) with exactly { access_token: accessToken }. Resolves undefined. Errors from
 * `post` (PlaidError) pass through.
 */
export async function removeItem(post: PlaidPost, accessToken: string, signal: AbortSignal): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END remove-item
```

## Context
PlaidPost and removeItemReply are in packages/server/src/plaid-client.ts. See createSignInLink there for the pattern.

## Tests
packages/server/src/plaid-client.test.ts (describe removeItem)

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.

