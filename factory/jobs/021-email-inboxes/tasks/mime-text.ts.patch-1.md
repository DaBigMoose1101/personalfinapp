target: packages/server/src/mime-text.ts
markers: plan-body

## Current code

```ts
// FACTORY:BEGIN plan-body
/**
 * Which parts of a message to fetch, in reading order. Never an attachment or anything inside an
 * attached message.
 *
 * A node's section is node.part, or "1" when it has none and is not a multipart (a message that
 * is a single part). The root is at depth 1, its children at depth 2, and so on. A node deeper
 * than MAX_DEPTH is skipped and sets `cut`.
 *
 * A non-multipart node is an ATTACHMENT when disposition is "attachment", or its type is
 * "message/rfc822", or its type is neither text/plain nor text/html and it has a file name
 * (dispositionParameters.filename or parameters.name). Each counts 1 in `attachments`; its
 * childNodes are never looked at. A text/plain or text/html node that is not an attachment gives
 * one part: { section, html, charset: parameters.charset or "us-ascii", encoding: encoding or
 * "7bit", size: size or 0, fallback: null }. Any other leaf gives nothing.
 *
 * "multipart/alternative": plan every child as a branch (their attachments count and their cut
 * flags hold). Use the LAST branch that contains an HTML part; else the FIRST branch that has
 * any part (plain text). Only the chosen branch's parts are used. When the chosen branch has
 * HTML and some other branch has only plain parts, the first such plain part (of the first such
 * branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not
 * set `cut`.
 * Other multiparts: the parts of all children, in order.
 *
 * At most MAX_PARTS parts in the result; more are dropped and set `cut`.
 */
export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
  return planNode(root, 1);
}
// FACTORY:END plan-body
```

## Failures, diagnosis and fixes
```
ReferenceError: planNode is not defined
```
1. planBody calls a helper that does not exist. Write the whole walk INSIDE planBody, as a local recursive arrow function declared in the body, e.g. `const walk = (node: MimeNode, depth: number): { parts: PlannedPart[]; attachments: number; cut: boolean } => ...`, following the doc comment exactly. Cap at MAX_PARTS once, at the end.

## Context
Types and constants are at the top of packages/server/src/mime-text.ts. The full specification of planBody is the doc comment above the stub (read the file).

## Tests
packages/server/src/mime-text.test.ts, describe planBody.

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
