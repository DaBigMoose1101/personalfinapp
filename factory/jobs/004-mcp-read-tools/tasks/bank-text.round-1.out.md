# patch bank-text.round-1

target: packages/shared/src/bank-text.ts
markers: clean-bank-text

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `cleanBankText` function in `packages/shared/src/bank-text.ts`.
The diagnosis says to remove the try/catch entirely because returning the raw input defeats the purpose of masking sensitive data.

Current code:
```ts
export function cleanBankText(text: string): string {
  try {
    // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.
    let result = text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");

    // Step 2: Collapse each run of whitespace to one space, and trim.
    result = result.replace(/\s+/g, " ").trim();

    // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).
    result = result.replace(/\d(?:[ -]?\d){7,}/g, "[number]");

    // Step 4: Truncate to 120 code points if longer, adding "...".
    if (Array.from(result).length > 120) {
      result = Array.from(result).slice(0, 117).join("") + "...";
    }

    return result;
  } catch {
    return text;
  }
}
```

Fix: Remove the `try { ... } catch { return text; }` wrapper.

Let's write the corrected function.
The doc comment should be kept exactly as provided.
The signature should be kept exactly as provided.

Corrected code:
```ts
/**
 * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
 * 1. Replace each control, format, surrogate, line separator or paragraph separator character
 *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
 * 2. Collapse each run of whitespace to one space, and trim.
 * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
 *    spaces or hyphens) with "[number]".
 * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
 *    Count and cut by code point (Array.from), never splitting a surrogate pair.
 * There is no fallback: if a step fails (only for input far beyond any bank text), the error
 * is thrown. Never catch it and return the input, which would be unmasked.
 */
export function cleanBankText(text: string): string {
  // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.
  let result = text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");

  // Step 2: Collapse each run of whitespace to one space, and trim.
  result = result.replace(/\s+/g, " ").trim();

  // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).
  result = result.replace(/\d(?:[ -]?\d){7,}/g, "[number]");

  // Step 4: Truncate to 120 code points if longer, adding "...".
  if (Array.from(result).length > 120) {
    result = Array.from(result).slice(0, 117).join("") + "...";
  }

  return result;
}
```

Wait, the instructions say: "Copy each doc comment exactly as shown (it has been updated)."
I will copy the doc comment exactly from the prompt.

Let's double check the exact doc comment from the prompt:
```ts
/**
 * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
 * 1. Replace each control, format, surrogate, line separator or paragraph separator character
 *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
 * 2. Collapse each run of whitespace to one space, and trim.
 * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
 *    spaces or hyphens) with "[number]".
 * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
 *    Count and cut by code point (Array.from), never splitting a surrogate pair.
 * There is no fallback: if a step fails (only for input far beyond any bank text), the error
 * is thrown. Never catch it and return the input, which would be unmasked.
 */
```

I will construct the function exactly as requested.
I will call `write_function` with marker `clean-bank-text` and the corrected code.
No other changes needed.
Checking constraints: "Add no imports, no new functions or classes; keep each signature. Copy each doc comment exactly as shown (it has been updated)."
Everything matches.
Proceeding. 
I'll format it carefully.
One minor point: the prompt's doc comment has a slight formatting, I'll preserve it exactly.
Let's generate the tool call. 
Wait, let's verify if `text.replace` could throw. It shouldn't for normal strings, but the prompt says "if a step fails... the error is thrown." So removing try/catch is correct.
All good.
Calling write_function. 
Code to write:
```ts
/**
 * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
 * 1. Replace each control, format, surrogate, line separator or paragraph separator character
 *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
 * 2. Collapse each run of whitespace to one space, and trim.
 * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
 *    spaces or hyphens) with "[number]".
 * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
 *    Count and cut by code point (Array.from), never splitting a surrogate pair.
 * There is no fallback: if a step fails (only for input far beyond any bank text), the error
 * is thrown. Never catch it and return the input, which would be unmasked.
 */
export function cleanBankText(text: string): string {
  // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.
  let result = text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");

  // Step 2: Collapse each run of whitespace to one space, and trim.
  result = result.replace(/\s+/g, " ").trim();

  // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).
  result = result.replace(/\d(?:[ -]?\d){7,}/g, "[number]");

  // Step 4: Truncate to 120 code points if longer, adding "...".
  if (Array.from(result).length > 120) {
    result = Array.from(result).slice(0, 117).join("") + "...";
  }

  return result;
}
```
Looks correct.
Proceeds. 
Note: I will ensure the exact spacing and line breaks match the prompt's doc comment.
The prompt's doc comment:
```
/**
 * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
 * 1. Replace each control, format, surrogate, line separator or paragraph separator character
 *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
 * 2. Collapse each run of whitespace to one space, and trim.
 * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
 *    spaces or hyphens) with "[number]".
 * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
 *    Count and cut by code point (Array.from), never splitting a surrogate pair.
 * There is no fallback: if a step fails (only for input far beyond any bank text), the error
 * is thrown. Never catch it and return the input, which would be unmasked.
 */
```
I will paste it exactly.
Ready. 
Calling tool. 
(Self-Correction/Verification during thought)
Wait, does the

### Tool write_function

```
{"marker":"clean-bank-text","code":"/**\n * Cleans one piece of text that came from a bank or merchant. Steps, in this order:\n * 1. Replace each control, format, surrogate, line separator or paragraph separator character\n *    (/[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}]/gu) with a space.\n * 2. Collapse each run of whitespace to one space, and trim.\n * 3. Replace each match of /\\d(?:[ -]?\\d){7,}/g (8 or more digits, which may be split by single\n *    spaces or hyphens) with \"[number]\".\n * 4. If the result is longer than 120 code points, keep the first 117 code points and add \"...\".\n *    Count and cut by code point (Array.from), never splitting a surrogate pair.\n * There is no fallback: if a step fails (only for input far beyond any bank text), the error\n * is thrown. Never catch it and return the input, which would be unmasked.\n */\nexport function cleanBankText(text: string): string {\n  // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.\n  let result = text.replace(/[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}]/gu, \" \");\n\n  // Step 2: Collapse each run of whitespace to one space, and trim.\n  result = result.replace(/\\s+/g, \" \").trim();\n\n  // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).\n  result = result.replace(/\\d(?:[ -]?\\d){7,}/g, \"[number]\");\n\n  // Step 4: Truncate to 120 code points if longer, adding \"...\".\n  if (Array.from(result).length > 120) {\n    result = Array.from(result).slice(0, 117).join(\"\") + \"...\";\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 29 lines between the clean-bank-text markers; all functions written
```

## Stopped: every marker written
