# patch imap-source.round-1

target: packages/server/src/imap-source.ts
markers: search-criteria

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `searchCriteria` function in `packages/server/src/imap-source.ts`.
The issue is that `setDate` and `getDate` use local time, which causes problems across DST changes.
The fix is to replace `toDate.setDate(toDate.getDate() + 1)` with `toDate.setUTCDate(toDate.getUTCDate() + 1)`.

Let's look at the current code:
```ts
  if (query.to) {
    const toDate = new Date(`${query.to}T00:00:00.000Z`);
    toDate.setDate(toDate.getDate() + 1);
    criteria.before = toDate;
  }
```

I need to change it to:
```ts
  if (query.to) {
    const toDate = new Date(`${query.to}T00:00:00.000Z`);
    toDate.setUTCDate(toDate.getUTCDate() + 1);
    criteria.before = toDate;
  }
```

I will call `write_function` with the marker `search-criteria` and the corrected function.
The rest of the function remains exactly the same.
Let's construct the full function code.

```ts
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
    toDate.setUTCDate(toDate.getUTCDate() + 1);
    criteria.before = toDate;
  }

  if (Object.keys(criteria).length === 0) return { all: true };
  return criteria;
}
```

Check constraints:
- Use only the file's existing imports. (None added)
- Don't add module-level functions, exports or imports. (Checked)
- Strict TypeScript with noUncheckedIndexedAccess. (Checked)
- Keep the doc comment above the function. (Checked)
- Apply numbered fixes. (Checked)

I will call `write_function` now.

### Tool write_function

```
{"marker":"search-criteria","code":"/**\n * The imapflow search for a query; the criteria are combined with AND by IMAP:\n * text -> { text }, sender -> { from: sender }, from -> { since: new Date(`${from}T00:00:00.000Z`) },\n * to -> { before: the day AFTER `to` at 00:00:00.000Z }. With none of them: { all: true }.\n * limit and offset are not part of it.\n */\nexport function searchCriteria(query: MailQuery): SearchObject {\n  const criteria: Record<string, unknown> = {};\n\n  if (query.text) criteria.text = query.text;\n  if (query.sender) criteria.from = query.sender;\n  if (query.from) criteria.since = new Date(`${query.from}T00:00:00.000Z`);\n  if (query.to) {\n    const toDate = new Date(`${query.to}T00:00:00.000Z`);\n    toDate.setUTCDate(toDate.getUTCDate() + 1);\n    criteria.before = toDate;\n  }\n\n  if (Object.keys(criteria).length === 0) return { all: true };\n  return criteria;\n}"}
```

→

```
OK: wrote 21 lines between the search-criteria markers; all functions written
```

## Stopped: every marker written
