target: packages/server/src/config.ts
markers: parse-lookup-url

## Functions
```ts
/**
 * Reads the FINAPP_LOOKUP_URL setting: the address of the search service used to look up
 * merchants. `undefined` or "" returns undefined (lookup is off). Otherwise the value must parse
 * with `new URL`, have no user name and no password, and use https:, or http: only when the
 * hostname is "127.0.0.1", "localhost" or "[::1]". Anything else throws RangeError with the
 * message "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a
 * user name or password". The message never contains the value.
 */
export function parseLookupUrl(value: string | undefined): URL | undefined {
  throw new Error("not implemented");
}
```

## Context
new URL(value) throws TypeError for text that is not an address. url.hostname of an IPv6 address keeps the brackets ("[::1]"). url.username and url.password are "" when absent.

## Tests
describe("parseLookupUrl") in packages/server/src/config.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

