# patch receipt-check.ts.rework-3

target: packages/shared/src/receipt-check.ts
markers: text-currencies, find-occurrences

## Turn 1 (tool_calls)

### Thinking

Let me analyze the patch brief carefully.

The target file is `packages/shared/src/receipt-check.ts` and I need to fix two functions: `text-currencies` and `find-occurrences`.

Looking at the current implementations:

1. **textCurrencies**: The function currently returns `{ bareDollarIsUsd, unmarkedIsUsd }`, but according to the new rules, it should only return `{ bareDollarIsUsd }`. The `unmarkedIsUsd` calculation depended on checks for foreign codes, symbols, "$", and "USD", which are no longer needed.

2. **findOccurrences**: The function has a branch that sets `usd = true` when there's no marker at all but the number has two decimals and `currencies.unmarkedIsUsd` is true. This branch needs to be deleted.

Let me trace through the fixes:

**Fix 1: textCurrencies**
- Delete code that only served unmarkedIsUsd
- This includes:
  - The check for FOREIGN_CODES as whole words
  - The check for currency symbol other than "$"
  - The check for "$" anywhere
  - The check for "USD" as whole word
  - The calculation of `hasForeign`, `hasUsd`, and `unmarkedIsUsd`
- Keep only the calculation of `bareDollarIsUsd`

**Fix 2: findOccurrences**
- Delete the branch that sets `usd` from a two-decimal unmarked number
- This is the `else` branch that checks `if (num.twoDecimals && currencies.unmarkedIsUsd)`
- Keep everything else

Let me write the corrected functions:

**textCurrencies:**
```ts
export function textCurrencies(text: string): TextCurrencies {
  // Check for prefixDollar: "$" with a run of letters touching it on the left that is exactly one of FOREIGN_DOLLAR_PREFIXES
  const prefixDollarRe = new RegExp(`(?<!\\p{L})(?:${FOREIGN_DOLLAR_PREFIXES.join("|")})\\$`, "u");
  const prefixDollar = prefixDollarRe.test(text);

  // Check for DOLLAR_CODES as whole words
  const dollarCodeRe = new RegExp(`(?<!\\p{L})(?:${DOLLAR_CODES.join("|")})(?!\\p{L})`, "u");
  const hasDollarCode = dollarCodeRe.test(text);

  const bareDollarIsUsd = !prefixDollar && !hasDollarCode;

  return { bareDollarIsUsd };
}
```

**findOccurrences:**
The function needs to remove the unmarkedIsUsd logic and keep the rest of the occurrence detection logic intact.

### Tool write_function

```
{"marker":"text-currencies","code":"/**\n * Whether a \"$\" without a prefix means US dollars in this text. \"Whole word\" means no letter\n * (\\p{L}) touches it (\"USD25\" still holds the word USD; \"XUSD\" does not). Codes are matched in\n * uppercase only.\n * bareDollarIsUsd is true unless some \"$\" has, touching it on the left, a run of letters that is\n * exactly one of FOREIGN_DOLLAR_PREFIXES, or one of DOLLAR_CODES is a whole word in the text.\n * Returns { bareDollarIsUsd } and nothing else.\n * Linear time: patterns such as /(?<![A-Za-z])(?:C|CA|...)\\$/ with a fixed list are fine.\n */\nexport function textCurrencies(text: string): TextCurrencies {\n  // Check for prefixDollar: \"$\" with a run of letters touching it on the left that is exactly one of FOREIGN_DOLLAR_PREFIXES\n  const prefixDollarRe = new RegExp(`(?<!\\\\p{L})(?:${FOREIGN_DOLLAR_PREFIXES.join(\"|\")})\\\\$`, \"u\");\n  const prefixDollar = prefixDollarRe.test(text);\n\n  // Check for DOLLAR_CODES as whole words\n  const dollarCodeRe = new RegExp(`(?<!\\\\p{L})(?:${DOLLAR_CODES.join(\"|\")})(?!\\\\p{L})`, \"u\");\n  const hasDollarCode = dollarCodeRe.test(text);\n\n  const bareDollarIsUsd = !prefixDollar && !hasDollarCode;\n\n  return { bareDollarIsUsd };\n}"}
```

→

```
OK: wrote 22 lines between the text-currencies markers; still to write: find-occurrences
```

### Tool write_function

```
{"marker":"find-occurrences","code":"/**\n * The places in `text` where the amount `cents` stands, in order. For each findNumbers(text) entry\n * with that cents value, take before = markerBefore(text, start) and after = markerAfter(text,\n * end). Then:\n * - foreign: before.currency or after is \"foreign\" (foreign beats USD);\n * - usd (only when not foreign): true if before.currency or after is \"usd\"; else if\n *   before.currency is \"dollar\", currencies.bareDollarIsUsd; else false. An amount with no marker\n *   of its own is never USD, whatever else the text says;\n * - credit: before.credit.\n * A number with no marker at all AND no two decimals is not an occurrence (leave it out). Every\n * other match is one, even if it is neither usd nor foreign.\n */\nexport function findOccurrences(text: string, cents: number, currencies: TextCurrencies): Occurrence[] {\n  const results: Occurrence[] = [];\n  const numbers = findNumbers(text);\n\n  for (const num of numbers) {\n    if (num.cents !== cents) continue;\n\n    const before = markerBefore(text, num.start);\n    const after = markerAfter(text, num.end);\n\n    // Determine foreign\n    const foreign = before.currency === 'foreign' || after === 'foreign';\n\n    // Determine usd (only when not foreign)\n    let usd = false;\n    if (!foreign) {\n      if (before.currency === 'usd' || after === 'usd') {\n        usd = true;\n      } else if (before.currency === 'dollar') {\n        usd = currencies.bareDollarIsUsd;\n      } else {\n        // No marker at all - an amount with no marker of its own is never USD\n        usd = false;\n      }\n    }\n\n    // Determine credit\n    const credit = before.credit;\n\n    // Skip if no marker at all AND no two decimals\n    if (before.currency === null && after === null && !num.twoDecimals) {\n      continue;\n    }\n\n    results.push({ start: num.start, usd, foreign, credit });\n  }\n\n  return results;\n}"}
```

→

```
OK: wrote 51 lines between the find-occurrences markers; all functions written
```

## Stopped: every marker written
