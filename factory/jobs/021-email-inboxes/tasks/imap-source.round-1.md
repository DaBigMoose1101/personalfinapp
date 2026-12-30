target: packages/server/src/imap-source.ts
markers: search-criteria

## Current code

```ts
// FACTORY:BEGIN search-criteria
/**
 * The imapflow search for a query; the criteria are combined with AND by IMAP:
 * text -> { text }, sender -> { from: sender }, from -> { since: new Date(`${from}T00:00:00.000Z`) },
 * to -> { before: the day AFTER `to` at 00:00:00.000Z }. With none of them: { all: true }.
 * limit and offset are not part of it.
 */
export function searchCriteria(query: MailQuery): SearchObject {
  const criteria: Record<string, unknown> = {};

  if (query.text) criteria.text = query.text;
  if (query.sender) criteria.from = query.sender;
  if (query.from) criteria.since = new Date(`${query.from}T00:00:00.000Z`);
  if (query.to) {
    const toDate = new Date(`${query.to}T00:00:00.000Z`);
    toDate.setDate(toDate.getDate() + 1);
    criteria.before = toDate;
  }

  if (Object.keys(criteria).length === 0) return { all: true };
  return criteria;
}
// FACTORY:END search-criteria
```

## Failures, diagnosis and fixes
Across a DST change, setDate/getDate work in local time, so `before` is not UTC midnight.
1. Replace `toDate.setDate(toDate.getDate() + 1)` with `toDate.setUTCDate(toDate.getUTCDate() + 1)`. Change nothing else.

## Context


## Tests
packages/server/src/imap-source.test.ts, describe 'searchCriteria across a clock change'

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
