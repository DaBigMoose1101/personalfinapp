target: packages/web/src/format.ts
markers: format-date-time

## Functions

```ts
// FACTORY:BEGIN format-date-time
/**
 * An ISO date-time as local date and time, without seconds, in the dashboard's style:
 * "Dec 23, 2026, 3:04 PM". Uses new Date(iso).toLocaleString("en-US", { dateStyle: "medium",
 * timeStyle: "short" }). `iso` is a valid date-time.
 */
export function formatDateTime(iso: string): string {
  throw new Error("not implemented");
}
// FACTORY:END format-date-time
```

## Context

Nothing else is needed.

## Tests

packages/web/src/format.test.ts

## Constraints

Do NOT read any file; call write_function for each marker straight away. Only the imports already in the file. No new module-level functions (local functions inside a body are fine). Strict TypeScript.
