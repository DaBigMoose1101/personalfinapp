target: packages/server/src/config.ts
markers: parse-port

## Functions

```ts
// FACTORY:BEGIN parse-port
/**
 * Reads the FINAPP_PORT setting.
 * `undefined` or "" returns DEFAULT_PORT. Otherwise the value must consist only of
 * ASCII digits (no spaces, sign, decimal point or exponent) and be from 1024 to 65535.
 * Anything else throws RangeError with the message
 * "FINAPP_PORT must be a whole number from 1024 to 65535".
 */
export function parsePort(value: string | undefined): number {
  throw new Error("not implemented");
}
// FACTORY:END parse-port
```

## Context

`DEFAULT_PORT` (= 4827) is already imported from @finapp/shared.

## Tests

packages/server/src/config.test.ts

## Constraints

- No imports beyond what the file has.
- Check the characters with a regex such as /^[0-9]+$/ before converting; `Number()` alone accepts "1e4", "0x1000" and spaces.
