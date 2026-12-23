# patch lookup-query.round-3.patch-1

target: packages/server/src/lookup.ts
markers: lookup-query

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `lookupQuery` function in `packages/server/src/lookup.ts`.
The marker is `lookup-query`.
The issues are:
1. `words` is declared as `const` but reassigned. Change to `let words`.
2. `noUncheckedIndexedAccess` makes `words[i]`, `words[i-1]`, `words[i+1]` possibly undefined. Use non-null assertions `!`.
3. Fix the `monthNames` regex to correctly match abbreviated months like "jan", "dec", etc.
4. Fix `isMonthGlued` to handle ordinal suffixes like "st", "nd", "rd", "th" before checking the month name.

Let's carefully apply the fixes to the code.

Current code:
```ts
export function lookupQuery(merchant: string): string {
  // Step 1: Normalize and replace [number] with space
  let text = merchant.normalize("NFKC").replace(/\[number\]/g, " ");

  // Step 2: Split on whitespace, drop words with "@", then split on *, #, :
  const words = text
    .split(/\s+/)
    .filter((w) => !w.includes("@"))
    .flatMap((w) => w.split(/[*#:]/))
    .filter((w) => w !== "");
  // ...
```

Fix 1: Change `const words` to `let words`.

Fix 2:
Inside the loop:
`const w = words[i]!;`
`words[i - 1]!`
`words[i + 1]!`

Fix 3:
`monthNames = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?$/i;`

Fix 4:
`isMonthGlued` currently:
```ts
  const isMonthGlued = (w: string): boolean =>
    monthNames.test(w.replace(/\p{Nd}/gu, "")) && /\p{Nd}/u.test(w);
```
Should be:
```ts
  const isMonthGlued = (w: string): boolean =>
    monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")) && /\p{Nd}/u.test(w);
```

Wait, the diagnosis says:
`isMonthGlued: has a digit, and monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")).`

Let's check the exact wording for fix 4:
`isMonthGlued: has a digit, and monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")).`

So the new `isMonthGlued` should be:
```ts
  const isMonthGlued = (w: string): boolean =>
    monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")) && /\p{Nd}/u.test(w);
```

Let's assemble the corrected function.

```ts
export function lookupQuery(merchant: string): string {
  // Step 1: Normalize and replace [number] with space
  let text = merchant.normalize("NFKC").replace(/\[number\]/g, " ");

  // Step 2: Split on whitespace, drop words with "@", then split on *, #, :
  let words = text
    .split(/\s+/)
    .filter((w) => !w.includes("@"))
    .flatMap((w) => w.split(/[*#:]/))
    .filter((w) => w !== "");

  // Helpers for step 3
  const monthNames = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?$/i;
  const isMoneyMarker = (w: string): boolean =>
    /\p{Sc}/u.test(w) || /^(usd|eur|gbp|cad)$/i.test(w);

  const isMonthGlued = (w: string): boolean =>
    monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")) && /\p{Nd}/u.test(w);

  // Step 3: Drop words with digits if conditions hold
  const toDrop = new Set<number>();
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (!/\p{Nd}/u.test(w)) continue;

    // a. 3 or more digits
    if ((w.match(/\p{Nd}/gu) || []).length >= 3) {
      toDrop.add(i);
      continue;
    }

    // b. two digits with only non-letter, non-digit between them
    if (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u.test(w)) {
      toDrop.add(i);
      continue;
    }

    // c. currency sign
    if (/\p{Sc}/u.test(w)) {
      toDrop.add(i);
      continue;
    }

    // d. month glued to a number
    if (isMonthGlued(w)) {
      toDrop.add(i);
      continue;
    }

    // e. neighbor is month name or money marker
    if (i > 0 && (monthNames.test(words[i - 1]!) || isMoneyMarker(words[i - 1]!))) {
      toDrop.add(i);
      continue;
    }
    if (i < words.length - 1 && (monthNames.test(words[i + 1]!) || isMoneyMarker(words[i + 1]!))) {
      toDrop.add(i);
      continue;
    }
  }

  words = words.filter((_, i) => !toDrop.has(i));

  // Step 4: If more than 3 digits total, drop every word with a digit
  const totalDigits = words.reduce(
    (count, w) => count + (w.match(/\p{Nd}/gu) || []).length,
    0,
  );
  if (totalDigits > 3) {
    words = words.filter((w) => !/\p{Nd}/u.test(w));
  }

  // Join and check for letters
  const result = words.join(" ");
  if (!/\p{L}/u.test(result)) {
    return "";
  }
  return result;
}
```

Check against constraints:
- "Use only the imports already in the file; keep the signature and doc comment exactly." -> I will include the doc comment.
- "Follow the numbered fix instructions in order." -> Done.
- "Keep each signature byte-for-byte" -> Done.
- "Never use `any`, `@ts-ignore`, or a cast" -> Used `!` non-null assertion, which is allowed and specifically requested in fix 2.

One detail: `words[i - 1]!` and `words[i + 1]!` are used. The condition `i > 0` and `i < words.length - 1` guarantees they are defined, so `!` is safe.

Let's double check the `monthNames` regex from the prompt:
`monthNames = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?$/i`
Matches the fix instruction exactly.

Let's double check `isMonthGlued` from the prompt:
`isMonthGlued: has a digit, and monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")).`
So: `monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")) && /\p{Nd}/u.test(w)`
Matches exactly.

Wait, should I keep the exact doc comment? Yes.
I will construct the full function to pass to `write_function`.

One minor thing: `words[i - 1]!` might trigger a TS error if `noUncheckedIndexedAccess` is on, but `!` suppresses it. The prompt explicitly says: `Use const w = words[i]!;, words[i - 1]!, words[i + 1]!.` So it's fine.

Let's assemble the code carefully.

```ts
/**
 * The text to send for a cleaned merchant name, with amounts, dates and account numbers inside the
 * name taken out. A "digit" is any /\p{Nd}/u character. In order:
 * 1. merchant.normalize("NFKC"); replace every "[number]" with

### Tool write_function

```
{"marker":"lookup-query","code":"/**\n * The text to send for a cleaned merchant name, with amounts, dates and account numbers inside the\n * name taken out. A \"digit\" is any /\\p{Nd}/u character. In order:\n * 1. merchant.normalize(\"NFKC\"); replace every \"[number]\" with a space.\n * 2. Split on whitespace and drop words that contain \"@\". In the rest, treat \"*\", \"#\" and \":\" as\n *    spaces too (split again).\n * 3. Drop a word that has a digit if any of these holds (check neighbors in the list from step 2,\n *    before anything is dropped by this step):\n *    a. it has 3 or more digits;\n *    b. two of its digits have only non-letter, non-digit characters between them\n *       (/\\p{Nd}[^\\p{L}\\p{Nd}]+\\p{Nd}/u): 5.99, 12/25, 12_34;\n *    c. it has a currency sign (/\\p{Sc}/u);\n *    d. it is a month glued to a number: DEC25, 25DEC, 1st-style endings included (25thDec);\n *    e. the word before or after it is a month name or a money marker (has a currency sign, or is\n *       USD, EUR, GBP or CAD, ignoring case).\n *    Month names, ignoring case, the whole word with an optional final \".\": jan(uary), feb(ruary),\n *    mar(ch), apr(il), may, jun(e), jul(y), aug(ust), sep, sept(ember), oct(ober), nov(ember),\n *    dec(ember). So \"Market\" is not a month.\n * 4. If the words left hold more than 3 digits altogether, drop every word that has a digit.\n * Words without digits are kept. Join with one space. Returns \"\" if the result has no letter\n * (/\\p{L}/u).\n */\nexport function lookupQuery(merchant: string): string {\n  // Step 1: Normalize and replace [number] with space\n  let text = merchant.normalize(\"NFKC\").replace(/\\[number\\]/g, \" \");\n\n  // Step 2: Split on whitespace, drop words with \"@\", then split on *, #, :\n  let words = text\n    .split(/\\s+/)\n    .filter((w) => !w.includes(\"@\"))\n    .flatMap((w) => w.split(/[*#:]/))\n    .filter((w) => w !== \"\");\n\n  // Helpers for step 3\n  const monthNames = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\\.?$/i;\n  const isMoneyMarker = (w: string): boolean =>\n    /\\p{Sc}/u.test(w) || /^(usd|eur|gbp|cad)$/i.test(w);\n\n  const isMonthGlued = (w: string): boolean =>\n    monthNames.test(w.replace(/\\p{Nd}+(st|nd|rd|th)?/giu, \"\")) && /\\p{Nd}/u.test(w);\n\n  // Step 3: Drop words with digits if conditions hold\n  const toDrop = new Set<number>();\n  for (let i = 0; i < words.length; i++) {\n    const w = words[i]!;\n    if (!/\\p{Nd}/u.test(w)) continue;\n\n    // a. 3 or more digits\n    if ((w.match(/\\p{Nd}/gu) || []).length >= 3) {\n      toDrop.add(i);\n      continue;\n    }\n\n    // b. two digits with only non-letter, non-digit between them\n    if (/\\p{Nd}[^\\p{L}\\p{Nd}]+\\p{Nd}/u.test(w)) {\n      toDrop.add(i);\n      continue;\n    }\n\n    // c. currency sign\n    if (/\\p{Sc}/u.test(w)) {\n      toDrop.add(i);\n      continue;\n    }\n\n    // d. month glued to a number\n    if (isMonthGlued(w)) {\n      toDrop.add(i);\n      continue;\n    }\n\n    // e. neighbor is month name or money marker\n    if (i > 0 && (monthNames.test(words[i - 1]!) || isMoneyMarker(words[i - 1]!))) {\n      toDrop.add(i);\n      continue;\n    }\n    if (i < words.length - 1 && (monthNames.test(words[i + 1]!) || isMoneyMarker(words[i + 1]!))) {\n      toDrop.add(i);\n      continue;\n    }\n  }\n\n  words = words.filter((_, i) => !toDrop.has(i));\n\n  // Step 4: If more than 3 digits total, drop every word with a digit\n  const totalDigits = words.reduce(\n    (count, w) => count + (w.match(/\\p{Nd}/gu) || []).length,\n    0,\n  );\n  if (totalDigits > 3) {\n    words = words.filter((w) => !/\\p{Nd}/u.test(w));\n  }\n\n  // Join and check for letters\n  const result = words.join(\" \");\n  if (!/\\p{L}/u.test(result)) {\n    return \"\";\n  }\n  return result;\n}\n"}
```

→

```
OK: wrote 100 lines between the lookup-query markers; all functions written
```

## Stopped: every marker written
