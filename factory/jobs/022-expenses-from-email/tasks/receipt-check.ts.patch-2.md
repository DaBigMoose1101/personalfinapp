target: packages/shared/src/receipt-check.ts
markers: refund-mask

## Functions (current code)
```ts
/**
 * A Uint8Array of body.length: 1 at every index of a line that has a refund word
 * (mentionsRefund(line)), or whose nearest non-blank line above has one; else 0. Lines are split at
 * "\n"; a blank line is empty after trim(). Call mentionsRefund once per line, never once per
 * position, so it is linear time.
 */
export function refundMask(body: string): Uint8Array {
  const mask = new Uint8Array(body.length);
  const lines = body.split('\n');
  let prevNonBlankHasRefund = false;
  let pos = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineStart = pos;
    const lineEnd = pos + line.length;
    pos = lineEnd + 1; // +1 for the '\n' separator

    const isBlank = line.trim().length === 0;

    if (isBlank) {
      // Blank line: doesn't reset prevNonBlankHasRefund, marks nothing
    } else {
      const hasRefund = mentionsRefund(line);
      const lineHasRefund = hasRefund || prevNonBlankHasRefund;

      if (lineHasRefund) {
        for (let j = lineStart; j < lineEnd; j++) {
          mask[j] = 1;
        }
      }

      prevNonBlankHasRefund = hasRefund;
    }
  }

  return mask;
}
```
## Output
tsc: TS18048 "'line' is possibly 'undefined'" and TS2345 "'string | undefined' is not assignable to 'string'".

## Diagnosis and fixes
1. noUncheckedIndexedAccess: lines[i] is string | undefined. Iterate with for (const line of lines) (or lines[i]!). Behaviour is correct; change nothing else.

## Tests
packages/shared/src/receipt-check.test.ts

## Constraints
No new top-level functions or imports. No `any`.
