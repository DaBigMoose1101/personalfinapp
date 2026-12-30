target: packages/server/src/email-api.ts
markers: mark-submitted

## Functions
```ts
/**
 * `report` with `submitted` added to each message: true if some receipt (any status) has this
 * inboxId AND that messageId. Everything else is unchanged; inputs are not mutated.
 */
export function markSubmitted(report: SearchEmailReport, inboxId: string, receipts: Receipt[]): MarkedSearchReport {
  throw new Error("not implemented");
}

```
## Context
SearchEmailReport and MarkedSearchReport are declared above in packages/server/src/email-api.ts. Receipt: packages/shared/src/schemas.ts.

## Tests
packages/server/src/receipts-http.test.ts: "search_email's submitted mark".

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess.
